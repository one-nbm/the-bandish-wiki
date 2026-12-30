"use server";

import { cache } from 'react';
import { createClient } from '@supabase/supabase-js';
import { createClient as createServerClient } from '@/utils/supabase/server';
import { revalidatePath, revalidateTag } from 'next/cache';
import { CACHE_TAG_BANDISHES, CACHE_TAG_RAAGS } from '@/utils/supabase/cachedQueries';
import { normalizeTradition, normalizeLayArray, normalizeTaal, stripArtistTitles } from '@/utils/traditionFormatters';

function invalidatePublicCache(scope: 'bandishes' | 'raags' | 'both') {
  if (scope === 'bandishes' || scope === 'both') {
    revalidateTag(CACHE_TAG_BANDISHES, { expire: 0 });
  }
  if (scope === 'raags' || scope === 'both') {
    revalidateTag(CACHE_TAG_RAAGS, { expire: 0 });
  }
}

async function pingIndexNow(urls: string[]) {
  try {
    const host = "bandish-wiki.vercel.app";
    const key = "8f7b3c21a4e54823b190f898317d65ac";
    const keyLocation = `https://${host}/${key}.txt`;
    await fetch("https://www.bing.com/indexnow", {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({
        host,
        key,
        keyLocation,
        urlList: urls,
      }),
    });
  } catch (err) {
    console.error("IndexNow background ping failed:", err);
  }
}

export type UserRole = 'viewer' | 'contributor' | 'admin';

// ─── Role Resolution & Authorization Helpers ──────────────────────────────

const getAuthenticatedUserWithRole = cache(async () => {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user?.email) {
    return { user: null, role: 'viewer' as UserRole, supabaseAdmin: null, error: "Not authenticated." };
  }

  const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  const { data } = await supabaseAdmin
    .from('editors')
    .select('role')
    .eq('email', user.email)
    .single();

  const role = (data?.role as UserRole) || 'viewer';
  return { user, role, supabaseAdmin, error: null };
});

export async function getUserRole(): Promise<UserRole> {
  const { role } = await getAuthenticatedUserWithRole();
  return role;
}

// Backwards-compatible check: returns true if user is contributor or admin
export async function checkIsEditor(): Promise<boolean> {
  const role = await getUserRole();
  return role === 'admin' || role === 'contributor';
}

// Specific check for Level 3 Admin
export async function checkIsAdmin(): Promise<boolean> {
  const role = await getUserRole();
  return role === 'admin';
}

export async function signOutAction(): Promise<{ success: boolean; error?: string }> {
  try {
    const supabase = await createServerClient();
    await supabase.auth.signOut();
    revalidatePath('/', 'layout');
    return { success: true };
  } catch (error) {
    console.error("signOutAction error:", error);
    return { success: false, error: (error as Error).message };
  }
}

async function authorizeAdmin() {
  const auth = await getAuthenticatedUserWithRole();
  if (!auth.user || auth.role !== 'admin' || !auth.supabaseAdmin) {
    return { authorized: false, error: auth.error || "Unauthorized: Administrator privileges required.", supabaseAdmin: null, user: null };
  }
  return { authorized: true, error: null, supabaseAdmin: auth.supabaseAdmin, user: auth.user };
}

async function authorizeContributorOrAdmin() {
  const auth = await getAuthenticatedUserWithRole();
  if (!auth.user || (auth.role !== 'admin' && auth.role !== 'contributor') || !auth.supabaseAdmin) {
    return { authorized: false, error: auth.error || "Unauthorized: Contributor privileges required.", supabaseAdmin: null, user: null, role: auth.role };
  }
  return { authorized: true, error: null, supabaseAdmin: auth.supabaseAdmin, user: auth.user, role: auth.role };
}

// ─── Raag Actions (Direct Admin Mutations) ─────────────────────────────────

export async function deleteRaagSecurely(slug: string) {
  const { authorized, error, supabaseAdmin, user } = await authorizeAdmin();
  if (!authorized || !supabaseAdmin) return { success: false, error: error ?? "Unauthorized" };

  const { data: raagToDelete } = await supabaseAdmin
    .from('raags')
    .select('slug, name')
    .eq('slug', slug)
    .single();

  const { error: dbError } = await supabaseAdmin
    .from('raags')
    .delete()
    .eq('slug', slug);

  if (dbError) {
    console.error("Delete error:", dbError);
    return { success: false, error: "Failed to delete from database." };
  }

  if (raagToDelete) {
    const escapedName = (raagToDelete.name || '').replace(/"/g, '\\"');
    const { data: matchedContributions } = await supabaseAdmin
      .from('contributions')
      .select('id')
      .eq('status', 'approved')
      .or(`target_id.eq.${slug},title.eq."${escapedName}"`);

    if (matchedContributions && matchedContributions.length > 0) {
      await supabaseAdmin
        .from('contributions')
        .update({
          status: 'deleted',
          reviewer_email: user?.email || null,
          reviewer_notes: 'Raag was removed from the wiki by an administrator.',
          reviewed_at: new Date().toISOString()
        })
        .in('id', matchedContributions.map((c: any) => c.id));
    }
  }

  invalidatePublicCache('both');
  revalidatePath('/');
  revalidatePath('/raags');
  revalidatePath('/books');
  revalidatePath(`/raag/${slug}`);
  return { success: true };
}

export async function updateRaagSecurely(slug: string, updatedRaag: Record<string, unknown>) {
  const { authorized, error, supabaseAdmin } = await authorizeAdmin();
  if (!authorized || !supabaseAdmin) return { success: false, error: error ?? "Unauthorized" };

  const cleanName = typeof updatedRaag.name === "string" ? updatedRaag.name.trim() : "";
  if (!cleanName) {
    return { success: false, error: "Raag name cannot be empty." };
  }

  // Fetch previous name so renaming cascades cleanly to associated bandishes
  const { data: existingRaag } = await supabaseAdmin
    .from("raags")
    .select("name")
    .eq("slug", slug)
    .single();

  const sanitizedFurtherReading = Array.isArray(updatedRaag.further_reading)
    ? (updatedRaag.further_reading as Array<{ title?: string; url?: string; source?: string }>)
        .filter(
          (l) =>
            l &&
            typeof l.title === "string" &&
            l.title.trim().length > 0 &&
            typeof l.url === "string" &&
            /^https?:\/\/[^\s]+$/i.test(l.url.trim())
        )
        .map((l) => ({
          title: l.title!.trim(),
          url: l.url!.trim(),
          source: (l.source || "Archive").trim(),
        }))
    : undefined;

  const payload: Record<string, unknown> = {
    ...updatedRaag,
    name: cleanName,
  };
  if (sanitizedFurtherReading !== undefined) {
    payload.further_reading = sanitizedFurtherReading;
  }

  const { error: dbError } = await supabaseAdmin
    .from('raags')
    .update(payload)
    .eq('slug', slug);

  if (dbError) {
    console.error("Database error:", dbError);
    return { success: false, error: "Failed to save raag changes. Please try again." };
  }

  // Cascade rename to bandishes & staging_bandishes so no compositions are orphaned
  if (existingRaag?.name && existingRaag.name !== cleanName) {
    await Promise.all([
      supabaseAdmin
        .from("bandishes")
        .update({ raag: cleanName })
        .eq("raag", existingRaag.name),
      supabaseAdmin
        .from("staging_bandishes")
        .update({ raag: cleanName })
        .eq("raag", existingRaag.name),
    ]);
  }

  invalidatePublicCache('both');
  revalidatePath('/');
  revalidatePath('/raags');
  revalidatePath('/books');
  revalidatePath(`/raag/${slug}`);
  pingIndexNow([`https://bandish-wiki.vercel.app/raag/${slug}`, `https://bandish-wiki.vercel.app/raags`]);
  return { success: true };
}

export async function addRaagSecurely(newRaag: any) {
  const { authorized, error, supabaseAdmin } = await authorizeAdmin();
  if (!authorized || !supabaseAdmin) return { success: false, error: error ?? "Unauthorized" };

  const raagToInsert = { ...newRaag };

  if (!raagToInsert.id) {
    const { data: existingRaags, error: fetchError } = await supabaseAdmin
      .from("raags")
      .select("id");

    if (fetchError) {
      console.error("Fetch raags error:", fetchError);
      return { success: false, error: "Failed to allocate Raag ID." };
    }

    const currentIds = (existingRaags || [])
      .map((r: any) => parseInt(r.id, 10))
      .filter((n: number) => !isNaN(n));
    const maxId = currentIds.length > 0 ? Math.max(...currentIds) : 0;
    raagToInsert.id = String(maxId + 1).padStart(4, "0");
  }

  const { error: dbError } = await supabaseAdmin
    .from('raags')
    .insert([raagToInsert]);

  if (dbError) {
    console.error("Database error:", dbError);
    if (dbError.code === '23505') {
      return { success: false, error: "A Raag with this name/slug already exists." };
    }
    return { success: false, error: "Failed to save to database." };
  }

  invalidatePublicCache('raags');
  revalidatePath('/');
  revalidatePath('/raags');
  revalidatePath('/books');
  if (raagToInsert.slug) {
    revalidatePath(`/raag/${raagToInsert.slug}`);
    pingIndexNow([`https://bandish-wiki.vercel.app/raag/${raagToInsert.slug}`, `https://bandish-wiki.vercel.app/raags`]);
  }

  return { success: true, id: raagToInsert.id };
}

// ─── Bandish Actions (Direct Admin Mutations) ──────────────────────────────

export async function addBandishSecurely(newBandish: any) {
  const { authorized, error, supabaseAdmin } = await authorizeAdmin();
  if (!authorized || !supabaseAdmin) return { success: false, error: error ?? "Unauthorized", data: null };

  const sanitized = { ...newBandish };
  if ('tradition' in sanitized) sanitized.tradition = normalizeTradition(sanitized.tradition);
  if ('lay' in sanitized) sanitized.lay = normalizeLayArray(sanitized.lay);
  if ('taal' in sanitized && typeof sanitized.taal === 'string') {
    sanitized.taal = normalizeTaal(sanitized.taal);
  }
  if ('notes' in sanitized) {
    sanitized.notes = typeof sanitized.notes === 'string' && sanitized.notes.trim()
      ? sanitized.notes.trim()
      : null;
  }
  if (!sanitized.source_type) sanitized.source_type = 'human';

  const { data, error: dbError } = await supabaseAdmin
    .from('bandishes')
    .insert([sanitized])
    .select();

  if (dbError) {
    console.error("Database error:", dbError);
    return { success: false, error: "Failed to save to database.", data: null };
  }

  invalidatePublicCache('bandishes');
  revalidatePath('/');
  revalidatePath('/raags');
  revalidatePath('/books');
  if (sanitized.id) {
    revalidatePath(`/bandish/${sanitized.id}`);
    if (sanitized.is_published !== false) {
      pingIndexNow([`https://bandish-wiki.vercel.app/bandish/${sanitized.id}`]);
    }
  }
  if (sanitized.raag) {
    const raagSlug = sanitized.raag.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)+/g, "");
    revalidatePath(`/raag/${raagSlug}`);
  }

  return { success: true, data };
}

export async function updateBandishSecurely(id: string, updatedBandish: any) {
  const { authorized, error, supabaseAdmin } = await authorizeAdmin();
  if (!authorized || !supabaseAdmin) return { success: false, error: error ?? "Unauthorized", data: null };

  const sanitized = { ...updatedBandish };
  if ('tradition' in sanitized) sanitized.tradition = normalizeTradition(sanitized.tradition);
  if ('lay' in sanitized) sanitized.lay = normalizeLayArray(sanitized.lay);
  if ('taal' in sanitized && typeof sanitized.taal === 'string') {
    sanitized.taal = normalizeTaal(sanitized.taal);
  }
  if ('notes' in sanitized) {
    sanitized.notes = typeof sanitized.notes === 'string' && sanitized.notes.trim()
      ? sanitized.notes.trim()
      : null;
  }

  const { data, error: dbError } = await supabaseAdmin
    .from('bandishes')
    .update(sanitized)
    .eq('id', id)
    .select();

  if (dbError) {
    console.error("Database error:", dbError);
    return { success: false, error: "Failed to update database.", data: null };
  }

  invalidatePublicCache('bandishes');
  revalidatePath('/');
  revalidatePath(`/bandish/${id}`);
  if (updatedBandish.raag) {
    const raagSlug = updatedBandish.raag.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)+/g, "");
    revalidatePath(`/raag/${raagSlug}`);
  }
  pingIndexNow([`https://bandish-wiki.vercel.app/bandish/${id}`]);

  return { success: true, data };
}

export async function deleteBandishSecurely(id: string) {
  const { authorized, error, supabaseAdmin, user } = await authorizeAdmin();
  if (!authorized || !supabaseAdmin) return { success: false, error: error ?? "Unauthorized" };

  const { data: bandishToDelete } = await supabaseAdmin
    .from('bandishes')
    .select('id, title, contributor')
    .eq('id', id)
    .single();

  const { error: dbError } = await supabaseAdmin
    .from('bandishes')
    .delete()
    .eq('id', id);

  if (dbError) {
    console.error("Delete error:", dbError);
    return { success: false, error: "Failed to delete from database." };
  }

  if (bandishToDelete) {
    const escapedTitle = (bandishToDelete.title || '').replace(/"/g, '\\"');
    const { data: matchedContributions } = await supabaseAdmin
      .from('contributions')
      .select('id, contributor_email, title')
      .eq('status', 'approved')
      .or(`target_id.eq.${id},title.eq."${escapedTitle}"`);

    if (matchedContributions && matchedContributions.length > 0) {
      const idsToMark = matchedContributions.map((c: any) => c.id);
      await supabaseAdmin
        .from('contributions')
        .update({
          status: 'deleted',
          reviewer_email: user?.email || null,
          reviewer_notes: 'Bandish was removed from the wiki by an administrator.',
          reviewed_at: new Date().toISOString()
        })
        .in('id', idsToMark);
    }
  }

  invalidatePublicCache('bandishes');
  revalidatePath('/');
  revalidatePath(`/bandish/${id}`);
  return { success: true };
}

export async function bulkAddBandishesSecurely(bandishesArray: any[], passcode: string) {
  const { authorized, error, supabaseAdmin } = await authorizeAdmin();
  if (!authorized || !supabaseAdmin) return { success: false, error: error ?? "Unauthorized" };

  if (passcode !== process.env.ADMIN_PASSCODE) {
    return { success: false, error: "Invalid Admin Passcode" };
  }

  const BATCH_SIZE = 100;
  for (let i = 0; i < bandishesArray.length; i += BATCH_SIZE) {
    const chunk = bandishesArray.slice(i, i + BATCH_SIZE);
    const { error: dbError } = await supabaseAdmin
      .from('bandishes')
      .insert(chunk);

    if (dbError) {
      console.error(`Bulk insert error at batch ${i}-${i + chunk.length}:`, dbError);
      return { success: false, error: `Failed to bulk upload at item ${i}: ${dbError.message}` };
    }
  }

  invalidatePublicCache('bandishes');
  revalidatePath('/');
  revalidatePath('/raags');
  revalidatePath('/books');
  return { success: true };
}

// ─── Contributor Submissions (Approval Queue) ─────────────────────────────

export async function submitBandishContribution(bandishData: any, notes?: string) {
  const { authorized, error, supabaseAdmin, user } = await authorizeContributorOrAdmin();
  if (!authorized || !supabaseAdmin || !user) return { success: false, error: error ?? "Unauthorized" };

  const contributorName = user.user_metadata?.contributor_name || user.email?.split('@')[0] || "The Bandish Wiki";

  const { data, error: dbError } = await supabaseAdmin
    .from('contributions')
    .insert([{
      type: 'new_bandish',
      status: 'pending',
      title: bandishData.title || 'Untitled Bandish',
      data: { ...bandishData, contributor: contributorName },
      contributor_email: user.email!,
      contributor_name: contributorName,
      contributor_notes: notes || null
    }])
    .select()
    .single();

  if (dbError) {
    console.error("Contribution submission error:", dbError);
    return { success: false, error: "Failed to submit bandish for approval." };
  }

  return { success: true, data };
}

export async function submitBandishEdit(targetId: string, updatedData: any, originalData: any, notes?: string) {
  const { authorized, error, supabaseAdmin, user } = await authorizeContributorOrAdmin();
  if (!authorized || !supabaseAdmin || !user) return { success: false, error: error ?? "Unauthorized" };

  const contributorName = user.user_metadata?.contributor_name || user.email?.split('@')[0] || "The Bandish Wiki";

  const { data, error: dbError } = await supabaseAdmin
    .from('contributions')
    .insert([{
      type: 'edit_bandish',
      status: 'pending',
      target_id: targetId,
      title: updatedData.title || originalData?.title || 'Bandish Edit',
      data: updatedData,
      original_data: originalData || null,
      contributor_email: user.email!,
      contributor_name: contributorName,
      contributor_notes: notes || null
    }])
    .select()
    .single();

  if (dbError) {
    console.error("Edit submission error:", dbError);
    return { success: false, error: "Failed to submit edit for approval." };
  }

  return { success: true, data };
}

export async function submitRaagContribution(raagData: any, notes?: string) {
  const { authorized, error, supabaseAdmin, user } = await authorizeContributorOrAdmin();
  if (!authorized || !supabaseAdmin || !user) return { success: false, error: error ?? "Unauthorized" };

  const contributorName = user.user_metadata?.contributor_name || user.email?.split('@')[0] || "The Bandish Wiki";

  const { data, error: dbError } = await supabaseAdmin
    .from('contributions')
    .insert([{
      type: 'new_raag',
      status: 'pending',
      title: raagData.name || 'Untitled Raag',
      data: { ...raagData, contributor: contributorName },
      contributor_email: user.email!,
      contributor_name: contributorName,
      contributor_notes: notes || null
    }])
    .select()
    .single();

  if (dbError) {
    console.error("Raag contribution error:", dbError);
    return { success: false, error: "Failed to submit raag for approval." };
  }

  return { success: true, data };
}

export async function submitRaagEdit(targetSlug: string, updatedData: any, originalData: any, notes?: string) {
  const { authorized, error, supabaseAdmin, user } = await authorizeContributorOrAdmin();
  if (!authorized || !supabaseAdmin || !user) return { success: false, error: error ?? "Unauthorized" };

  const contributorName = user.user_metadata?.contributor_name || user.email?.split('@')[0] || "The Bandish Wiki";

  const { data, error: dbError } = await supabaseAdmin
    .from('contributions')
    .insert([{
      type: 'edit_raag',
      status: 'pending',
      target_id: targetSlug,
      title: updatedData.name || originalData?.name || 'Raag Edit',
      data: updatedData,
      original_data: originalData || null,
      contributor_email: user.email!,
      contributor_name: contributorName,
      contributor_notes: notes || null
    }])
    .select()
    .single();

  if (dbError) {
    console.error("Raag edit submission error:", dbError);
    return { success: false, error: "Failed to submit raag edit for approval." };
  }

  return { success: true, data };
}

export async function submitRenditionContribution(bandishId: string, renditionData: any, notes?: string) {
  const { authorized, error, supabaseAdmin, user } = await authorizeContributorOrAdmin();
  if (!authorized || !supabaseAdmin || !user) return { success: false, error: error ?? "Unauthorized" };

  const contributorName = user.user_metadata?.contributor_name || user.email?.split('@')[0] || "The Bandish Wiki";

  const { data, error: dbError } = await supabaseAdmin
    .from('contributions')
    .insert([{
      type: 'new_rendition',
      status: 'pending',
      target_id: bandishId,
      title: renditionData.title || renditionData.artist || 'New Rendition',
      data: renditionData,
      contributor_email: user.email!,
      contributor_name: contributorName,
      contributor_notes: notes || null
    }])
    .select()
    .single();

  if (dbError) {
    console.error("Rendition submission error:", dbError);
    return { success: false, error: "Failed to submit rendition for approval." };
  }

  return { success: true, data };
}

export async function getMyContributions() {
  const { authorized, error, supabaseAdmin, user } = await authorizeContributorOrAdmin();
  if (!authorized || !supabaseAdmin || !user) return { success: false, error: error ?? "Unauthorized", data: [] };

  const { data, error: dbError } = await supabaseAdmin
    .from('contributions')
    .select('*')
    .eq('contributor_email', user.email)
    .order('created_at', { ascending: false });

  if (dbError) {
    console.error("Fetch contributions error:", dbError);
    return { success: false, error: "Failed to fetch contributions.", data: [] };
  }

  return { success: true, data: data || [] };
}

// ─── Admin Review & Approval Queue Actions ────────────────────────────────

export async function getPendingContributions() {
  const { authorized, error, supabaseAdmin } = await authorizeAdmin();
  if (!authorized || !supabaseAdmin) return { success: false, error: error ?? "Unauthorized", data: [] };

  const { data, error: dbError } = await supabaseAdmin
    .from('contributions')
    .select('*')
    .eq('status', 'pending')
    .order('created_at', { ascending: false });

  if (dbError) {
    console.error("Fetch pending contributions error:", dbError);
    return { success: false, error: "Failed to fetch pending contributions.", data: [] };
  }

  return { success: true, data: data || [] };
}

export async function approveContribution(contributionId: string) {
  const { authorized, error, supabaseAdmin, user } = await authorizeAdmin();
  if (!authorized || !supabaseAdmin || !user) return { success: false, error: error ?? "Unauthorized" };

  const { data: item, error: fetchError } = await supabaseAdmin
    .from('contributions')
    .select('*')
    .eq('id', contributionId)
    .single();

  if (fetchError || !item) {
    return { success: false, error: "Contribution not found." };
  }

  if (item.status !== 'pending') {
    return { success: false, error: `Contribution is already ${item.status}.` };
  }

  if (item.type === 'new_bandish') {
    const bandishToInsert = { ...item.data };
    if (!bandishToInsert.id) {
      const { data: existingBandishes } = await supabaseAdmin.from('bandishes').select('id');
      const currentIds = (existingBandishes || [])
        .map((b: any) => parseInt(b.id, 10))
        .filter((n: number) => !isNaN(n));
      const maxId = currentIds.length > 0 ? Math.max(...currentIds) : 0;
      bandishToInsert.id = String(maxId + 1);
    }
    const { error: insertErr } = await supabaseAdmin.from('bandishes').insert([bandishToInsert]);
    if (insertErr) {
      console.error("Approve insert bandish error:", insertErr);
      return { success: false, error: "Failed to publish bandish into library." };
    }
  } else if (item.type === 'edit_bandish') {
    const { error: updateErr } = await supabaseAdmin
      .from('bandishes')
      .update(item.data)
      .eq('id', item.target_id);
    if (updateErr) {
      console.error("Approve update bandish error:", updateErr);
      return { success: false, error: "Failed to update bandish in library." };
    }
  } else if (item.type === 'new_raag') {
    const raagToInsert = { ...item.data };
    if (!raagToInsert.id) {
      const { data: existingRaags } = await supabaseAdmin.from('raags').select('id');
      const currentIds = (existingRaags || [])
        .map((r: any) => parseInt(r.id, 10))
        .filter((n: number) => !isNaN(n));
      const maxId = currentIds.length > 0 ? Math.max(...currentIds) : 0;
      raagToInsert.id = String(maxId + 1).padStart(4, '0');
    }
    const { error: insertErr } = await supabaseAdmin.from('raags').insert([raagToInsert]);
    if (insertErr) {
      console.error("Approve insert raag error:", insertErr);
      return { success: false, error: "Failed to publish raag into library." };
    }
  } else if (item.type === 'edit_raag') {
    const { error: updateErr } = await supabaseAdmin
      .from('raags')
      .update(item.data)
      .eq('slug', item.target_id);
    if (updateErr) {
      console.error("Approve update raag error:", updateErr);
      return { success: false, error: "Failed to update raag in library." };
    }
  } else if (item.type === 'new_rendition') {
    const { data: targetBandish, error: targetErr } = await supabaseAdmin
      .from('bandishes')
      .select('youtube_renditions')
      .eq('id', item.target_id)
      .single();

    if (targetErr || !targetBandish) {
      return { success: false, error: "Target bandish not found for rendition." };
    }

    const currentRenditions = Array.isArray(targetBandish.youtube_renditions)
      ? [...targetBandish.youtube_renditions]
      : [];
    currentRenditions.push(item.data);

    const { error: renditionUpdateErr } = await supabaseAdmin
      .from('bandishes')
      .update({ youtube_renditions: currentRenditions })
      .eq('id', item.target_id);

    if (renditionUpdateErr) {
      console.error("Approve rendition error:", renditionUpdateErr);
      return { success: false, error: "Failed to add rendition to bandish." };
    }
  }

  let resolvedTargetId = item.target_id;
  if (item.type === 'new_bandish') {
    resolvedTargetId = item.data?.id || resolvedTargetId;
  } else if (item.type === 'new_raag') {
    resolvedTargetId = item.data?.slug || resolvedTargetId;
  }

  const { error: updateStatusErr } = await supabaseAdmin
    .from('contributions')
    .update({
      status: 'approved',
      target_id: resolvedTargetId,
      reviewer_email: user.email,
      reviewed_at: new Date().toISOString()
    })
    .eq('id', contributionId);

  if (updateStatusErr) {
    console.error("Update contribution status error:", updateStatusErr);
  }

  // Automatic Cache Revalidation & Real-Time Indexing Dispatch
  invalidatePublicCache('both');
  revalidatePath('/');
  revalidatePath('/raags');
  revalidatePath('/books');
  if (item.type === 'new_bandish' || item.type === 'edit_bandish') {
    const bandishId = resolvedTargetId;
    if (bandishId) {
      revalidatePath(`/bandish/${bandishId}`);
      pingIndexNow([`https://bandish-wiki.vercel.app/bandish/${bandishId}`]);
    }
    const raagName = item.data?.raag;
    if (raagName) {
      const raagSlug = raagName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)+/g, "");
      revalidatePath(`/raag/${raagSlug}`);
    }
  } else if (item.type === 'new_raag' || item.type === 'edit_raag') {
    const raagSlug = resolvedTargetId || item.data?.slug;
    if (raagSlug) {
      revalidatePath(`/raag/${raagSlug}`);
      pingIndexNow([`https://bandish-wiki.vercel.app/raag/${raagSlug}`, `https://bandish-wiki.vercel.app/raags`]);
    }
  } else if (item.type === 'new_rendition') {
    if (item.target_id) {
      revalidatePath(`/bandish/${item.target_id}`);
    }
  }

  return { success: true };
}

export async function denyContribution(contributionId: string, reason?: string) {
  const { authorized, error, supabaseAdmin, user } = await authorizeAdmin();
  if (!authorized || !supabaseAdmin || !user) return { success: false, error: error ?? "Unauthorized" };

  const { error: updateStatusErr } = await supabaseAdmin
    .from('contributions')
    .update({
      status: 'rejected',
      reviewer_email: user.email,
      reviewer_notes: reason || null,
      reviewed_at: new Date().toISOString()
    })
    .eq('id', contributionId);

  if (updateStatusErr) {
    console.error("Deny contribution error:", updateStatusErr);
    return { success: false, error: "Failed to reject contribution." };
  }

  return { success: true };
}

// ─── Index Queue Actions ───────────────────────────────────────────────────

export async function getRenditionsToIndex() {
  const { authorized, error, supabaseAdmin } = await authorizeContributorOrAdmin();
  if (!authorized || !supabaseAdmin) return { success: false, error: error ?? "Unauthorized", data: null };

  const { data, error: dbError } = await supabaseAdmin
    .from('renditions_to_index')
    .select('*')
    .order('created_at', { ascending: false });

  if (dbError) {
    console.error("Fetch error:", dbError);
    return { success: false, error: "Failed to fetch list.", data: null };
  }

  return { success: true, data };
}

export async function addRenditionToIndex(title: string, url: string) {
  const { authorized, error, supabaseAdmin } = await authorizeContributorOrAdmin();
  if (!authorized || !supabaseAdmin) return { success: false, error: error ?? "Unauthorized", data: null };

  const { data, error: dbError } = await supabaseAdmin
    .from('renditions_to_index')
    .insert([{ title, url }])
    .select('*')
    .single();

  if (dbError) {
    console.error("Insert error:", dbError);
    return { success: false, error: "Failed to add rendition.", data: null };
  }

  return { success: true, data };
}

export async function restoreRenditionToIndex(item: {
  id?: string;
  title: string;
  url: string;
  created_at?: string;
}) {
  const { authorized, error, supabaseAdmin } = await authorizeContributorOrAdmin();
  if (!authorized || !supabaseAdmin) return { success: false, error: error ?? "Unauthorized", data: null };

  const payload: Record<string, string> = {
    title: item.title,
    url: item.url,
  };
  if (item.created_at) {
    payload.created_at = item.created_at;
  }

  const { data, error: dbError } = await supabaseAdmin
    .from('renditions_to_index')
    .insert([payload])
    .select('*')
    .single();

  if (dbError) {
    console.error("Restore rendition error:", dbError);
    return { success: false, error: "Failed to restore recording.", data: null };
  }

  return { success: true, data };
}

export async function deleteRenditionFromIndex(id: string) {
  const { authorized, error, supabaseAdmin } = await authorizeContributorOrAdmin();
  if (!authorized || !supabaseAdmin) return { success: false, error: error ?? "Unauthorized" };

  const { error: dbError } = await supabaseAdmin
    .from('renditions_to_index')
    .delete()
    .eq('id', id);

  if (dbError) {
    console.error("Delete error:", dbError);
    return { success: false, error: "Failed to delete rendition." };
  }

  return { success: true };
}

// ─── Rendition Sync & Autocomplete ─────────────────────────────────────────

interface RenditionSyncPayload {
  artist: string;
  url: string;
  title?: string;
  year?: string;
  isVideo?: boolean;
  bandishes?: string[];
}

interface BandishRenditionSyncRow {
  id: string;
  title: string;
  youtube_renditions?: RenditionSyncPayload[] | null;
}

type RangeQueryClient = Awaited<ReturnType<typeof createServerClient>>;

async function fetchAllBandishesWithRange<T>(
  client: RangeQueryClient,
  columns: string
): Promise<{ data: T[] | null; error: unknown }> {
  const PAGE_SIZE = 1000;
  const allRows: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await client
      .from('bandishes')
      .select(columns)
      .order('id', { ascending: true })
      .range(from, from + PAGE_SIZE - 1);
    if (error) return { data: null, error };
    if (!data || data.length === 0) break;
    allRows.push(...(data as T[]));
    if (data.length < PAGE_SIZE) break;
  }
  return { data: allRows, error: null };
}

export async function getAllBandishTitles() {
  const supabase = await createServerClient();
  const { data, error } = await fetchAllBandishesWithRange<{ title: string | null }>(supabase, 'title');
  if (error || !data) return { success: false, data: [] as string[] };
  return { success: true, data: data.map((b) => b.title).filter((t): t is string => Boolean(t)) };
}

export async function getAllRenditionArtists() {
  const supabase = await createServerClient();
  const { data, error } = await fetchAllBandishesWithRange<{ youtube_renditions: RenditionSyncPayload[] | null }>(
    supabase,
    'youtube_renditions'
  );

  const canonicalArtists = [
    "Bhimsen Joshi",
    "Jasraj",
    "Amir Khan",
    "Kishori Amonkar",
    "Kumar Gandharva",
    "Ulhas Kashalkar",
    "Bade Ghulam Ali Khan",
    "Ashwini Bhide Deshpande",
    "C. R. Vyas",
    "Rashid Khan",
    "D. V. Paluskar",
    "Jitendra Abhisheki",
    "Veena Sahasrabuddhe",
    "Kaushiki Chakraborty",
    "Venkatesh Kumar",
    "Ajoy Chakrabarty",
    "Prabha Atre",
    "Girija Devi",
    "Shobha Gurtu",
    "Mallikarjun Mansur",
    "Gangubai Hangal",
    "Sanjeev Abhyankar",
    "Salamat Ali Khan",
    "Nazakat Ali Khan",
    "Arati Ankalikar-Tikekar",
    "Ram Marathe"
  ];

  if (error || !data) return { success: true, data: canonicalArtists.sort((a, b) => a.localeCompare(b)) };

  const artistMap = new Map<string, string>();
  canonicalArtists.forEach(a => artistMap.set(a.toLowerCase(), a));

  data.forEach((row: any) => {
    if (Array.isArray(row.youtube_renditions)) {
      row.youtube_renditions.forEach((r: any) => {
        if (r && typeof r.artist === 'string' && r.artist.trim()) {
          const cleanArtist = stripArtistTitles(r.artist);
          const lower = cleanArtist.toLowerCase();
          if (cleanArtist && !artistMap.has(lower)) {
            artistMap.set(lower, cleanArtist);
          }
        }
      });
    }
  });

  const merged = Array.from(artistMap.values()).sort((a, b) => a.localeCompare(b));
  return { success: true, data: merged };
}

export async function getAllRaagMetadata() {
  const supabase = await createServerClient();
  const { data, error } = await supabase.from('raags').select('thaat, samay, vadi, samvadi');

  const canonicalThaats = [
    "Asawari",
    "Bhairav",
    "Bhairavi",
    "Bilawal",
    "Kafi",
    "Kalyan",
    "Khamaj",
    "Marwa",
    "Purvi",
    "Todi"
  ];

  const canonicalSamays = [
    "Morning (6 AM – 9 AM)",
    "Late Morning (9 AM – 12 PM)",
    "Afternoon (12 PM – 3 PM)",
    "Late Afternoon (3 PM – 6 PM)",
    "Evening (6 PM – 9 PM)",
    "Night (9 PM – 12 AM)",
    "Late Night (12 AM – 3 AM)",
    "Pre-Dawn (3 AM – 6 AM)",
    "Any Time"
  ];

  const canonicalSwaras = [
    "Sa", "Shadja (S)",
    "Re", "Rishabh (R)", "Komal Rishabh (r)",
    "Ga", "Gandhar (G)", "Gandhar (Ga)", "Komal Gandhar (g)",
    "Ma", "Madhyam (M)", "Madhyam (m)", "Teevra Madhyam (m)",
    "Pa", "Pancham (P)", "Pancham (Pa)",
    "Dha", "Dhaivat (D)", "Dhaivat (Dha)", "Komal Dhaivat (d)",
    "Ni", "Nishad (N)", "Nishad (Ni)", "Komal Nishad (n)"
  ];

  if (error || !data) {
    return {
      success: true,
      data: {
        thaats: canonicalThaats,
        samays: canonicalSamays,
        vadis: canonicalSwaras,
        samvadis: canonicalSwaras,
      }
    };
  }

  const thaatSet = new Set<string>(canonicalThaats);
  const samaySet = new Set<string>(canonicalSamays);
  const vadiSet = new Set<string>(canonicalSwaras);
  const samvadiSet = new Set<string>(canonicalSwaras);

  data.forEach((r: any) => {
    if (r.thaat?.trim()) thaatSet.add(r.thaat.trim());
    if (r.samay?.trim()) samaySet.add(r.samay.trim());
    if (r.vadi?.trim()) vadiSet.add(r.vadi.trim());
    if (r.samvadi?.trim()) samvadiSet.add(r.samvadi.trim());
  });

  return {
    success: true,
    data: {
      thaats: Array.from(thaatSet).sort((a, b) => a.localeCompare(b)),
      samays: Array.from(samaySet),
      vadis: Array.from(vadiSet),
      samvadis: Array.from(samvadiSet),
    }
  };
}


export async function syncRenditionAcrossBandishes(
  oldRendition: RenditionSyncPayload | null,
  newRendition: RenditionSyncPayload | null,
  currentBandishId?: string
) {
  const { authorized, error, supabaseAdmin } = await authorizeContributorOrAdmin();
  if (!authorized || !supabaseAdmin) return { success: false, error: error ?? "Unauthorized" };

  const normalizeTitle = (t: unknown) => (typeof t === "string" ? t.trim() : "");
  const oldTitles = Array.isArray(oldRendition?.bandishes)
    ? oldRendition.bandishes.map(normalizeTitle).filter(Boolean)
    : [];
  const rawNewTitles = Array.isArray(newRendition?.bandishes)
    ? newRendition.bandishes.map(normalizeTitle).filter(Boolean)
    : [];

  const targetUrl = (oldRendition ? oldRendition.url : newRendition?.url || "").trim();
  if (!targetUrl) {
    return { success: false, error: "Missing rendition URL." };
  }

  // Paginate across all bandishes so compositions beyond PostgREST's 1,000-row
  // default limit (and renamed compositions whose stale title differs from
  // oldRendition.bandishes) are always discovered.
  const { data: allBandishes, error: fetchError } =
    await fetchAllBandishesWithRange<BandishRenditionSyncRow>(
      supabaseAdmin,
      'id, title, youtube_renditions'
    );

  if (fetchError || !allBandishes) {
    console.error("Fetch error:", fetchError);
    return { success: false, error: "Failed to fetch bandishes." };
  }

  const newTitleSet = new Set(rawNewTitles.map((t) => t.toLowerCase()));
  const oldTitleSet = new Set(oldTitles.map((t) => t.toLowerCase()));

  // Build canonical casing for stored `bandishes` array using live titles where matched
  const liveTitleByLower = new Map<string, string>();
  for (const b of allBandishes) {
    if (typeof b.title === "string" && b.title.trim()) {
      liveTitleByLower.set(b.title.trim().toLowerCase(), b.title);
    }
  }
  const canonicalNewTitles = rawNewTitles.map(
    (t) => liveTitleByLower.get(t.toLowerCase()) || t
  );

  // If an edit was opened on a bandish whose title was renamed after the rendition
  // was created, ensure the current bandish still receives the update when its
  // stale old title matches none of the live rows and currentBandishId wasn't removed.
  const currentBandish = currentBandishId
    ? allBandishes.find((b) => String(b.id) === String(currentBandishId))
    : undefined;
  const anyNewTitleExistsInDb = rawNewTitles.some((t) =>
    liveTitleByLower.has(t.toLowerCase())
  );

  const sanitizedRendition: RenditionSyncPayload | null = newRendition
    ? {
        ...newRendition,
        url: typeof newRendition.url === "string" ? newRendition.url.trim() : newRendition.url,
        year: typeof newRendition.year === "string" ? newRendition.year.trim() : "",
        artist:
          typeof newRendition.artist === "string"
            ? stripArtistTitles(newRendition.artist)
            : newRendition.artist,
        bandishes: canonicalNewTitles,
      }
    : null;

  let updatedCount = 0;
  for (const b of allBandishes) {
    const renditions = Array.isArray(b.youtube_renditions) ? [...b.youtube_renditions] : [];
    const existingIndex = renditions.findIndex(
      (r) => typeof r?.url === "string" && r.url.trim() === targetUrl
    );
    const titleLower = normalizeTitle(b.title).toLowerCase();
    const isAffectedByTitle =
      newTitleSet.has(titleLower) || oldTitleSet.has(titleLower);
    const isCurrentStaleMatch =
      Boolean(oldRendition) &&
      Boolean(currentBandish) &&
      String(b.id) === String(currentBandish?.id) &&
      existingIndex >= 0 &&
      !anyNewTitleExistsInDb &&
      rawNewTitles.length > 0;

    if (existingIndex < 0 && !isAffectedByTitle && String(b.id) !== String(currentBandishId || "")) {
      continue;
    }

    const shouldHaveRendition =
      sanitizedRendition !== null && (newTitleSet.has(titleLower) || isCurrentStaleMatch);

    let changed = false;
    if (shouldHaveRendition && sanitizedRendition) {
      const renditionForBandish = isCurrentStaleMatch
        ? {
            ...sanitizedRendition,
            bandishes: Array.from(
              new Set([
                b.title,
                ...canonicalNewTitles.filter((t) => liveTitleByLower.has(t.toLowerCase())),
              ])
            ),
          }
        : sanitizedRendition;
      if (existingIndex >= 0) {
        renditions[existingIndex] = renditionForBandish;
        changed = true;
      } else if (newTitleSet.has(titleLower)) {
        renditions.push(renditionForBandish);
        changed = true;
      }
    } else if (existingIndex >= 0) {
      renditions.splice(existingIndex, 1);
      changed = true;
    }

    if (!changed) continue;

    const { error: updateError } = await supabaseAdmin
      .from('bandishes')
      .update({ youtube_renditions: renditions })
      .eq('id', b.id);

    if (updateError) {
      console.error("Rendition sync update error:", updateError);
      return { success: false, error: `Failed to update bandish "${b.title}".` };
    }

    updatedCount++;
    revalidatePath(`/bandish/${b.id}`);
  }

  if (oldRendition && updatedCount === 0) {
    return {
      success: false,
      error: "Could not find this rendition on any composition to update.",
    };
  }

  invalidatePublicCache('bandishes');
  if (currentBandishId) {
    revalidatePath(`/bandish/${currentBandishId}`);
  }

  return { success: true };
}

// Removes a rendition (identified by URL) from every bandish that contains it,
// plus the bandish it was opened from. Does not depend on the titles stored
// inside the rendition, which go stale when a bandish is renamed.
export async function deleteRenditionSecurely(url: string, currentBandishId: string) {
  const { authorized, error, supabaseAdmin } = await authorizeContributorOrAdmin();
  if (!authorized || !supabaseAdmin) return { success: false, error: error ?? "Unauthorized" };

  if (!url) return { success: false, error: "Missing rendition URL." };

  const cleanUrl = url.trim();

  // Paginate across all bandishes (avoiding Postgres .contains() on JSON column
  // and PostgREST's 1,000-row default limit).
  const { data: allBandishes, error: fetchError } =
    await fetchAllBandishesWithRange<BandishRenditionSyncRow>(
      supabaseAdmin,
      'id, title, youtube_renditions'
    );

  if (fetchError || !allBandishes) {
    console.error("Rendition lookup error:", fetchError);
    return { success: false, error: "Failed to look up bandishes." };
  }

  const targets = new Map<string, BandishRenditionSyncRow>();
  for (const b of allBandishes) {
    if (Array.isArray(b.youtube_renditions) && b.youtube_renditions.some((r) => r?.url?.trim() === cleanUrl)) {
      targets.set(String(b.id), b);
    }
  }

  if (currentBandishId && !targets.has(String(currentBandishId))) {
    const current = allBandishes.find((b) => String(b.id) === String(currentBandishId));
    if (current) targets.set(String(current.id), current);
  }

  let removedCount = 0;
  for (const b of targets.values()) {
    const existing = Array.isArray(b.youtube_renditions) ? b.youtube_renditions : [];
    const remaining = existing.filter((r) => r?.url?.trim() !== cleanUrl);
    if (remaining.length === existing.length) continue;

    const { error: updateError } = await supabaseAdmin
      .from('bandishes')
      .update({ youtube_renditions: remaining })
      .eq('id', b.id);

    if (updateError) {
      console.error("Rendition delete update error:", updateError);
      return { success: false, error: `Failed to update bandish "${b.title}".` };
    }

    removedCount++;
    revalidatePath(`/bandish/${b.id}`);
  }

  if (removedCount === 0) {
    return { success: false, error: "Rendition was not found on any bandish." };
  }

  invalidatePublicCache('bandishes');
  return { success: true };
}

// ─── OCR Staging & Verification Queue Actions (Admin Only) ─────────────────

export interface StagingDiffSummary {
  agreement_ratio: number;
  disagreed_tokens: Array<{ pass_a: string; pass_b: string }>;
  has_uncertain_markers: boolean;
}

export interface StagingBandishRecord {
  id: string;
  book: string;
  source_file: string | null;
  pdf_page: number | null;
  book_page: string | null;
  item_index: number;
  scan_image_url: string | null;
  title: string;
  raag: string;
  taal: string;
  lay: string[];
  composer: string;
  tradition: string;
  lyrics: {
    devanagari: string;
    english: string;
  };
  ocr_pass_a?: string | null;
  ocr_pass_b?: string | null;
  ocr_model_a: string | null;
  ocr_model_b: string | null;
  diff_summary: StagingDiffSummary;
  status: 'pending' | 'needs_review' | 'approved' | 'rejected' | 'duplicate';
  matched_bandish_id: string | null;
  approved_bandish_id: string | null;
  reviewer_notes: string | null;
  raag_ang?: string | null;
  created_at: string;
  reviewed_at: string | null;
}

export async function getStagingCounts(): Promise<{
  success: boolean;
  totalPending: number;
  needsReview: number;
  totalAll: number;
}> {
  const { authorized, supabaseAdmin } = await authorizeAdmin();
  if (!authorized || !supabaseAdmin) {
    return { success: false, totalPending: 0, needsReview: 0, totalAll: 0 };
  }

  const { data, error } = await supabaseAdmin
    .from('staging_bandishes')
    .select('status');

  if (error || !data) {
    return { success: false, totalPending: 0, needsReview: 0, totalAll: 0 };
  }

  let totalPending = 0;
  let needsReview = 0;
  for (const row of data) {
    if (row.status === 'pending' || row.status === 'needs_review') {
      totalPending++;
    }
    if (row.status === 'needs_review') {
      needsReview++;
    }
  }

  return {
    success: true,
    totalPending,
    needsReview,
    totalAll: data.length,
  };
}

const STAGING_BANDISH_COLUMNS =
  "id, book, source_file, pdf_page, book_page, item_index, scan_image_url, title, raag, taal, lay, composer, tradition, lyrics, ocr_model_a, ocr_model_b, diff_summary, status, matched_bandish_id, approved_bandish_id, reviewer_notes, raag_ang, created_at, reviewed_at";

export async function getStagingOcrPasses(id: string): Promise<{
  success: boolean;
  ocr_pass_a: string | null;
  ocr_pass_b: string | null;
}> {
  const { authorized, supabaseAdmin } = await authorizeAdmin();
  if (!authorized || !supabaseAdmin || !id) {
    return { success: false, ocr_pass_a: null, ocr_pass_b: null };
  }

  const { data, error } = await supabaseAdmin
    .from("staging_bandishes")
    .select("ocr_pass_a, ocr_pass_b")
    .eq("id", id)
    .single();

  if (error || !data) {
    return { success: false, ocr_pass_a: null, ocr_pass_b: null };
  }

  return {
    success: true,
    ocr_pass_a: (data.ocr_pass_a as string | null) ?? null,
    ocr_pass_b: (data.ocr_pass_b as string | null) ?? null,
  };
}

export async function getStagingBandishes(bookFilter?: string): Promise<{
  success: boolean;
  data: StagingBandishRecord[];
  error?: string;
}> {
  const { authorized, error, supabaseAdmin } = await authorizeAdmin();
  if (!authorized || !supabaseAdmin) {
    return { success: false, data: [], error: error ?? "Unauthorized" };
  }

  const batchSize = 1000;
  const buildPageQuery = (from: number, to: number, withCount: boolean) => {
    let query = supabaseAdmin
      .from('staging_bandishes')
      .select(STAGING_BANDISH_COLUMNS, withCount ? { count: 'exact' } : undefined)
      .order('book', { ascending: true })
      .order('pdf_page', { ascending: true })
      .order('item_index', { ascending: true })
      .order('id', { ascending: true })
      .range(from, to);

    if (bookFilter && bookFilter !== 'all') {
      query = query.eq('book', bookFilter);
    }
    return query;
  };

  // Fetch chunk 0 + exact count first, then fetch all remaining pages in parallel (2 round-trips instead of N sequential)
  const { data: firstData, count, error: firstError } = await buildPageQuery(0, batchSize - 1, true);
  if (firstError) {
    console.error("getStagingBandishes error:", firstError);
    return { success: false, data: [], error: firstError.message };
  }

  const allRows: StagingBandishRecord[] = [...((firstData as StagingBandishRecord[]) || [])];
  const total = count ?? allRows.length;

  if (total > batchSize) {
    const remainingQueries = [];
    for (let from = batchSize; from < total; from += batchSize) {
      const to = Math.min(from + batchSize - 1, total - 1);
      remainingQueries.push(buildPageQuery(from, to, false));
    }

    const results = await Promise.all(remainingQueries);
    for (const res of results) {
      if (res.error) {
        console.error("getStagingBandishes chunk error:", res.error);
        return { success: false, data: [], error: res.error.message };
      }
      if (res.data) {
        allRows.push(...(res.data as StagingBandishRecord[]));
      }
    }
  }

  return { success: true, data: allRows };
}

export interface BandishOverwriteSnapshot {
  title: string;
  raag: string;
  taal: string;
  lay: string[] | string | null;
  composer: string | null;
  tradition: string | null;
  book: string | null;
  lyrics: { devanagari?: string; english?: string } | null;
  scan_image_url: string | null;
  source_page: string | null;
  raag_ang: string | null;
}

function formatFriendlyStagingError(actionLabel: string, rawError?: { message?: string; code?: string } | null): string {
  const code = rawError?.code || "";
  const msg = (rawError?.message || "").toLowerCase();
  if (code === "23505" || msg.includes("duplicate key")) {
    return `Couldn't ${actionLabel} because a matching entry already exists. Refresh or attach as a lyric version instead.`;
  }
  if (msg.includes("fetch failed") || msg.includes("network") || msg.includes("timeout")) {
    return `Network interruption while trying to ${actionLabel} — your edits are still in the form. Please retry.`;
  }
  if (code === "42501" || msg.includes("permission") || msg.includes("unauthorized")) {
    return `Admin session expired while trying to ${actionLabel}. Sign in again and retry.`;
  }
  return `Couldn't ${actionLabel} right now — your edits are still safe in the form. Please try again.`;
}

function normalizeStagingRaagKey(r: string): string {
  return r
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .replace(/aa+/g, "a")
    .replace(/ee/g, "i")
    .replace(/oo/g, "u")
    .replace(/^darbari$/, "darbarikanada")
    .replace(/^todi$/, "miyankitodi")
    .replace(/^gaurmalhar$/, "gaudmalhar")
    .replace(/^gaundmalhar$/, "gaudmalhar")
    .replace(/^vasant$/, "basant");
}

function normalizeStagingTitleKey(t: string): string {
  return t.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function matchesLiveBandishForDuplicate(
  rowTitle: string,
  rowRaag: string,
  liveIndex: Array<{ titleKey: string; raagRaw: string; raagKey: string }>
): boolean {
  const normTitle = normalizeStagingTitleKey(rowTitle);
  const normRaag = rowRaag.toLowerCase().trim();
  const normRaagKey = normalizeStagingRaagKey(normRaag);
  if (!normTitle) return false;
  return liveIndex.some((b) => {
    const raagMatches = b.raagRaw === normRaag || (normRaagKey !== "" && b.raagKey === normRaagKey);
    if (!raagMatches || !b.titleKey) return false;
    const prefixMatch = b.titleKey.slice(0, 12) === normTitle.slice(0, 12);
    return b.titleKey === normTitle || (normTitle.length >= 10 && prefixMatch);
  });
}

export async function updateStagingBandish(
  id: string,
  updates: {
    title: string;
    raag: string;
    taal: string;
    lay: string[];
    composer: string;
    tradition: string;
    book: string;
    lyrics: { devanagari: string; english: string };
    reviewer_notes?: string | null;
  }
) {
  const { authorized, error, supabaseAdmin } = await authorizeAdmin();
  if (!authorized || !supabaseAdmin) {
    return { success: false, error: error ?? "Unauthorized" };
  }

  const sanitized = {
    title: updates.title.trim(),
    raag: updates.raag.trim(),
    taal: normalizeTaal(updates.taal),
    lay: normalizeLayArray(updates.lay),
    composer: updates.composer.trim() || 'unknown',
    tradition: normalizeTradition(updates.tradition || 'N/A'),
    book: updates.book.trim(),
    lyrics: {
      devanagari: updates.lyrics.devanagari.trim(),
      english: updates.lyrics.english.trim(),
    },
    reviewer_notes: updates.reviewer_notes ?? null,
  };

  const { data, error: dbError } = await supabaseAdmin
    .from('staging_bandishes')
    .update(sanitized)
    .eq('id', id)
    .select()
    .single();

  if (dbError) {
    console.error("updateStagingBandish error:", dbError);
    return { success: false, error: formatFriendlyStagingError("save staging edits", dbError) };
  }

  revalidatePath('/editor/verify');
  return { success: true, data };
}

export async function approveStagingBandish(
  stagingId: string,
  finalData: {
    title: string;
    raag: string;
    taal: string;
    lay: string[];
    composer: string;
    tradition: string;
    book: string;
    lyrics: { devanagari: string; english: string };
    reviewer_notes?: string | null;
  },
  mode: 'publish' | 'private_draft' | 'update_matched' | 'add_lyric_version',
  matchedBandishId?: string | null
): Promise<{
  success: boolean;
  bandishId?: string;
  addedVersionId?: string;
  previousSnapshot?: BandishOverwriteSnapshot;
  error?: string;
}> {
  const { authorized, error, supabaseAdmin, user } = await authorizeAdmin();
  if (!authorized || !supabaseAdmin || !user) {
    return { success: false, error: error ?? "Unauthorized" };
  }

  const title = finalData.title.trim();
  const raag = finalData.raag.trim();
  const taal = finalData.taal.trim() ? normalizeTaal(finalData.taal) : "";
  const devanagari = finalData.lyrics.devanagari.trim();
  const english = finalData.lyrics.english.trim();

  if (!title || !raag || !taal || !devanagari || !english) {
    return { success: false, error: "Title, Raag, Taal, Devanagari lyrics, and English lyrics are all required." };
  }

  const contributorName = user.user_metadata?.contributor_name || "Neil Lote";
  const normalizedLay = normalizeLayArray(finalData.lay);
  const normalizedTradition = normalizeTradition(finalData.tradition || "N/A");
  const normalizedComposer = finalData.composer.trim() || "unknown";
  const book = finalData.book.trim() || null;

  // Fetch provenance metadata (300 DPI scan crop URL, printed book page & raag_ang) from staging row
  const { data: stagingMeta } = await supabaseAdmin
    .from('staging_bandishes')
    .select('scan_image_url, book_page, raag_ang')
    .eq('id', stagingId)
    .single();

  const scanImageUrl = stagingMeta?.scan_image_url ?? null;
  const sourcePage = stagingMeta?.book_page ? String(stagingMeta.book_page) : null;
  const raagAng = stagingMeta?.raag_ang ? String(stagingMeta.raag_ang).trim() : null;

  let targetBandishId: string;
  let addedVersionId: string | undefined;
  let previousSnapshot: BandishOverwriteSnapshot | undefined;

  if (mode === 'update_matched' && matchedBandishId) {
    // Capture snapshot before overwriting so Undo can restore the exact prior live bandish
    const { data: existingBefore, error: snapErr } = await supabaseAdmin
      .from('bandishes')
      .select('title, raag, taal, lay, composer, tradition, book, lyrics, scan_image_url, source_page, raag_ang')
      .eq('id', matchedBandishId)
      .single();

    if (snapErr || !existingBefore) {
      console.error("approveStagingBandish snapshot fetch error:", snapErr);
      return { success: false, error: formatFriendlyStagingError("locate the existing bandish", snapErr) };
    }
    previousSnapshot = existingBefore as BandishOverwriteSnapshot;

    const updatePayload: Record<string, unknown> = {
      title,
      raag,
      taal,
      lay: normalizedLay,
      composer: normalizedComposer,
      tradition: normalizedTradition,
      book,
      lyrics: { devanagari, english },
    };
    if (scanImageUrl) updatePayload.scan_image_url = scanImageUrl;
    if (sourcePage) updatePayload.source_page = sourcePage;
    if (raagAng) updatePayload.raag_ang = raagAng;

    const { data: updated, error: updateErr } = await supabaseAdmin
      .from('bandishes')
      .update(updatePayload)
      .eq('id', matchedBandishId)
      .select('id, is_published')
      .single();

    if (updateErr || !updated) {
      console.error("approveStagingBandish update_matched error:", updateErr);
      return { success: false, error: formatFriendlyStagingError("overwrite the existing bandish", updateErr) };
    }
    targetBandishId = String(updated.id);
    if (updated.is_published !== false) {
      pingIndexNow([`https://bandish-wiki.vercel.app/bandish/${targetBandishId}`]);
    }
  } else if (mode === 'add_lyric_version' && matchedBandishId) {
    const { data: existingRow, error: fetchMatchErr } = await supabaseAdmin
      .from('bandishes')
      .select('id, is_published, lyric_versions')
      .eq('id', matchedBandishId)
      .single();

    if (fetchMatchErr || !existingRow) {
      console.error("approveStagingBandish fetchMatchErr:", fetchMatchErr);
      return { success: false, error: formatFriendlyStagingError("find the target bandish", fetchMatchErr) };
    }

    const currentVersions: BandishLyricVersion[] = Array.isArray(existingRow.lyric_versions)
      ? (existingRow.lyric_versions as BandishLyricVersion[])
      : [];

    const versionLabel = book
      ? sourcePage
        ? `${book} (${sourcePage})`
        : book
      : "Alternate Version";

    const newVersion: BandishLyricVersion = {
      id: crypto.randomUUID(),
      label: versionLabel,
      devanagari,
      english,
      taal,
      lay: normalizedLay,
      composer: normalizedComposer,
      tradition: normalizedTradition,
      source_book: book,
      source_page: sourcePage,
      source_type: 'ocr',
      scan_image_url: scanImageUrl,
      notes: finalData.reviewer_notes?.trim() || null,
      contributor: contributorName,
    };

    const { error: verUpdateErr } = await supabaseAdmin
      .from('bandishes')
      .update({ lyric_versions: [...currentVersions, newVersion] })
      .eq('id', matchedBandishId);

    if (verUpdateErr) {
      console.error("approveStagingBandish add_lyric_version error:", verUpdateErr);
      return { success: false, error: formatFriendlyStagingError("attach this lyric version", verUpdateErr) };
    }

    targetBandishId = String(existingRow.id);
    addedVersionId = newVersion.id;
    if (existingRow.is_published !== false) {
      pingIndexNow([`https://bandish-wiki.vercel.app/bandish/${targetBandishId}`]);
    }
  } else {
    const newId = crypto.randomUUID();
    const isPublished = mode === 'publish';
    const { data: inserted, error: insertErr } = await supabaseAdmin
      .from('bandishes')
      .insert([
        {
          id: newId,
          title,
          raag,
          raag_ang: raagAng,
          taal,
          lay: normalizedLay,
          composer: normalizedComposer,
          tradition: normalizedTradition,
          book,
          lyrics: { devanagari, english },
          youtube_renditions: [],
          contributor: contributorName,
          is_published: isPublished,
          source_type: 'ocr',
          scan_image_url: scanImageUrl,
          source_page: sourcePage,
        },
      ])
      .select('id')
      .single();

    if (insertErr || !inserted) {
      console.error("approveStagingBandish insert error:", insertErr);
      return { success: false, error: formatFriendlyStagingError("publish this bandish", insertErr) };
    }
    targetBandishId = String(inserted.id);
    if (isPublished) {
      pingIndexNow([`https://bandish-wiki.vercel.app/bandish/${targetBandishId}`]);
    }
  }

  const { error: stageErr } = await supabaseAdmin
    .from('staging_bandishes')
    .update({
      title,
      raag,
      taal,
      lay: normalizedLay,
      composer: normalizedComposer,
      tradition: normalizedTradition,
      book: book || '',
      lyrics: { devanagari, english },
      reviewer_notes: finalData.reviewer_notes ?? null,
      status: 'approved',
      approved_bandish_id: targetBandishId,
      reviewed_at: new Date().toISOString(),
    })
    .eq('id', stagingId);

  if (stageErr) {
    console.error("approveStagingBandish stage update error:", stageErr);
    return { success: false, error: formatFriendlyStagingError("update staging status", stageErr) };
  }

  invalidatePublicCache('bandishes');
  revalidatePath('/');
  revalidatePath('/editor');
  revalidatePath('/editor/verify');
  revalidatePath(`/bandish/${targetBandishId}`);
  const raagSlug = raag.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)+/g, "");
  if (raagSlug) revalidatePath(`/raag/${raagSlug}`);
  if (book) {
    const bookSlug = book.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)+/g, "");
    if (bookSlug) revalidatePath(`/book/${bookSlug}`);
  }

  return { success: true, bandishId: targetBandishId, addedVersionId, previousSnapshot };
}

export async function markStagingBandishStatus(
  id: string,
  status: 'pending' | 'needs_review' | 'rejected' | 'duplicate',
  notes?: string | null
) {
  const { authorized, error, supabaseAdmin } = await authorizeAdmin();
  if (!authorized || !supabaseAdmin) {
    return { success: false, error: error ?? "Unauthorized" };
  }

  const { error: dbError } = await supabaseAdmin
    .from('staging_bandishes')
    .update({
      status,
      reviewer_notes: notes ?? null,
      reviewed_at: status === 'rejected' || status === 'duplicate' ? new Date().toISOString() : null,
    })
    .eq('id', id);

  if (dbError) {
    console.error("markStagingBandishStatus error:", dbError);
    return { success: false, error: formatFriendlyStagingError("update queue status", dbError) };
  }

  revalidatePath('/editor');
  revalidatePath('/editor/verify');
  return { success: true };
}

export async function deleteStagingBandish(id: string) {
  const { authorized, error, supabaseAdmin } = await authorizeAdmin();
  if (!authorized || !supabaseAdmin) {
    return { success: false, error: error ?? "Unauthorized" };
  }

  const { error: dbError } = await supabaseAdmin
    .from('staging_bandishes')
    .delete()
    .eq('id', id);

  if (dbError) {
    console.error("deleteStagingBandish error:", dbError);
    return { success: false, error: formatFriendlyStagingError("delete this staging entry", dbError) };
  }

  revalidatePath('/editor');
  revalidatePath('/editor/verify');
  return { success: true };
}

export async function undoApproveStagingBandish(
  stagingId: string,
  bandishId: string,
  previousStatus: 'pending' | 'needs_review'
): Promise<{ success: boolean; error?: string }> {
  const { authorized, error, supabaseAdmin } = await authorizeAdmin();
  if (!authorized || !supabaseAdmin) {
    return { success: false, error: error ?? "Unauthorized" };
  }

  const { error: delErr } = await supabaseAdmin
    .from('bandishes')
    .delete()
    .eq('id', bandishId);

  if (delErr) {
    console.error("undoApproveStagingBandish delete error:", delErr);
    return { success: false, error: formatFriendlyStagingError("undo publication", delErr) };
  }

  const { error: stageErr } = await supabaseAdmin
    .from('staging_bandishes')
    .update({
      status: previousStatus,
      approved_bandish_id: null,
      reviewed_at: null,
    })
    .eq('id', stagingId);

  if (stageErr) {
    console.error("undoApproveStagingBandish stage reset error:", stageErr);
    return { success: false, error: formatFriendlyStagingError("return entry to the queue", stageErr) };
  }

  invalidatePublicCache('bandishes');
  revalidatePath('/');
  revalidatePath('/editor');
  revalidatePath('/editor/verify');
  revalidatePath('/books');
  return { success: true };
}

export async function undoAddLyricVersionStagingBandish(
  stagingId: string,
  bandishId: string,
  versionId: string,
  previousStatus: 'pending' | 'needs_review'
): Promise<{ success: boolean; error?: string }> {
  const { authorized, error, supabaseAdmin } = await authorizeAdmin();
  if (!authorized || !supabaseAdmin) {
    return { success: false, error: error ?? "Unauthorized" };
  }

  const { data: existingRow, error: fetchErr } = await supabaseAdmin
    .from('bandishes')
    .select('lyric_versions')
    .eq('id', bandishId)
    .single();

  if (fetchErr || !existingRow) {
    console.error("undoAddLyricVersion fetch error:", fetchErr);
    return { success: false, error: formatFriendlyStagingError("undo adding the lyric version", fetchErr) };
  }

  const currentVersions: BandishLyricVersion[] = Array.isArray(existingRow.lyric_versions)
    ? (existingRow.lyric_versions as BandishLyricVersion[])
    : [];
  const nextVersions = currentVersions.filter((v) => v.id !== versionId);

  const { error: updErr } = await supabaseAdmin
    .from('bandishes')
    .update({ lyric_versions: nextVersions })
    .eq('id', bandishId);

  if (updErr) {
    console.error("undoAddLyricVersion update error:", updErr);
    return { success: false, error: formatFriendlyStagingError("remove the attached lyric version", updErr) };
  }

  const { error: stageErr } = await supabaseAdmin
    .from('staging_bandishes')
    .update({
      status: previousStatus,
      approved_bandish_id: null,
      reviewed_at: null,
    })
    .eq('id', stagingId);

  if (stageErr) {
    console.error("undoAddLyricVersion stage reset error:", stageErr);
    return { success: false, error: formatFriendlyStagingError("restore entry to the queue", stageErr) };
  }

  invalidatePublicCache('bandishes');
  revalidatePath(`/bandish/${bandishId}`);
  revalidatePath('/editor');
  revalidatePath('/editor/verify');
  return { success: true };
}

export async function undoOverwriteStagingBandish(
  stagingId: string,
  bandishId: string,
  previousSnapshot: BandishOverwriteSnapshot,
  previousStatus: 'pending' | 'needs_review'
): Promise<{ success: boolean; error?: string }> {
  const { authorized, error, supabaseAdmin } = await authorizeAdmin();
  if (!authorized || !supabaseAdmin) {
    return { success: false, error: error ?? "Unauthorized" };
  }

  const { error: restoreErr } = await supabaseAdmin
    .from('bandishes')
    .update({
      title: previousSnapshot.title,
      raag: previousSnapshot.raag,
      taal: previousSnapshot.taal,
      lay: previousSnapshot.lay,
      composer: previousSnapshot.composer,
      tradition: previousSnapshot.tradition,
      book: previousSnapshot.book,
      lyrics: previousSnapshot.lyrics,
      scan_image_url: previousSnapshot.scan_image_url,
      source_page: previousSnapshot.source_page,
      raag_ang: previousSnapshot.raag_ang,
    })
    .eq('id', bandishId);

  if (restoreErr) {
    console.error("undoOverwriteStagingBandish restore error:", restoreErr);
    return { success: false, error: formatFriendlyStagingError("restore the previous bandish", restoreErr) };
  }

  const { error: stageErr } = await supabaseAdmin
    .from('staging_bandishes')
    .update({
      status: previousStatus,
      approved_bandish_id: null,
      reviewed_at: null,
    })
    .eq('id', stagingId);

  if (stageErr) {
    console.error("undoOverwriteStagingBandish stage reset error:", stageErr);
    return { success: false, error: formatFriendlyStagingError("restore entry to the queue", stageErr) };
  }

  invalidatePublicCache('bandishes');
  revalidatePath('/');
  revalidatePath(`/bandish/${bandishId}`);
  revalidatePath('/editor');
  revalidatePath('/editor/verify');
  return { success: true };
}

export async function dismissAllDuplicateStagingBandishes(
  bookFilter?: string,
  extraDuplicateIds?: string[]
): Promise<{
  success: boolean;
  dismissedIds: string[];
  dismissedEntries: Array<{ stagingId: string; previousStatus: 'pending' | 'needs_review' }>;
  error?: string;
}> {
  const { authorized, error, supabaseAdmin } = await authorizeAdmin();
  if (!authorized || !supabaseAdmin) {
    return { success: false, dismissedIds: [], dismissedEntries: [], error: error ?? "Unauthorized" };
  }

  let query = supabaseAdmin
    .from('staging_bandishes')
    .select('id, status, matched_bandish_id')
    .in('status', ['pending', 'needs_review']);

  if (bookFilter && bookFilter !== 'all') {
    query = query.eq('book', bookFilter);
  }

  const { data: rows, error: fetchErr } = await query;
  if (fetchErr) {
    console.error("dismissAllDuplicateStagingBandishes fetch error:", fetchErr);
    return {
      success: false,
      dismissedIds: [],
      dismissedEntries: [],
      error: formatFriendlyStagingError("load duplicate entries", fetchErr),
    };
  }

  const extraSet = new Set(extraDuplicateIds || []);
  const targets = ((rows || []) as Array<{ id: string; status: 'pending' | 'needs_review'; matched_bandish_id: string | null }>).filter(
    (row) => Boolean(row.matched_bandish_id) || extraSet.has(row.id)
  );

  const ids = targets.map((t) => t.id);
  const dismissedEntries = targets.map((t) => ({ stagingId: t.id, previousStatus: t.status }));
  if (ids.length === 0) {
    return { success: true, dismissedIds: [], dismissedEntries: [] };
  }

  const { error: updateErr } = await supabaseAdmin
    .from('staging_bandishes')
    .update({
      status: 'duplicate',
      reviewer_notes: 'Bulk dismissed matched duplicate',
      reviewed_at: new Date().toISOString(),
    })
    .in('id', ids);

  if (updateErr) {
    console.error("dismissAllDuplicateStagingBandishes update error:", updateErr);
    return {
      success: false,
      dismissedIds: [],
      dismissedEntries: [],
      error: formatFriendlyStagingError("dismiss duplicate entries", updateErr),
    };
  }

  revalidatePath('/editor');
  revalidatePath('/editor/verify');
  return { success: true, dismissedIds: ids, dismissedEntries };
}

export async function undoBulkDismissDuplicateStagingBandishes(
  entries: Array<{ stagingId: string; previousStatus: 'pending' | 'needs_review' }>
): Promise<{ success: boolean; restoredCount: number; error?: string }> {
  const { authorized, error, supabaseAdmin } = await authorizeAdmin();
  if (!authorized || !supabaseAdmin) {
    return { success: false, restoredCount: 0, error: error ?? "Unauthorized" };
  }
  if (entries.length === 0) {
    return { success: true, restoredCount: 0 };
  }

  const pendingIds = entries.filter((e) => e.previousStatus === 'pending').map((e) => e.stagingId);
  const needsReviewIds = entries.filter((e) => e.previousStatus === 'needs_review').map((e) => e.stagingId);

  if (pendingIds.length > 0) {
    const { error: e1 } = await supabaseAdmin
      .from('staging_bandishes')
      .update({ status: 'pending', reviewer_notes: null, reviewed_at: null })
      .in('id', pendingIds);
    if (e1) {
      console.error("undoBulkDismiss pending error:", e1);
      return { success: false, restoredCount: 0, error: formatFriendlyStagingError("undo bulk dismiss", e1) };
    }
  }
  if (needsReviewIds.length > 0) {
    const { error: e2 } = await supabaseAdmin
      .from('staging_bandishes')
      .update({ status: 'needs_review', reviewer_notes: null, reviewed_at: null })
      .in('id', needsReviewIds);
    if (e2) {
      console.error("undoBulkDismiss needs_review error:", e2);
      return { success: false, restoredCount: 0, error: formatFriendlyStagingError("undo bulk dismiss", e2) };
    }
  }

  revalidatePath('/editor');
  revalidatePath('/editor/verify');
  return { success: true, restoredCount: entries.length };
}

export async function approveAllStagingBandishes(options: {
  bookFilter?: string;
  statusScope: 'pending' | 'actionable';
  publishImmediately: boolean;
  excludeDuplicates?: boolean;
}): Promise<{
  success: boolean;
  approvedCount: number;
  skippedCount: number;
  skippedDuplicates: number;
  skippedUncertain: number;
  approvedMap: Record<string, string>;
  batchUndoEntries: Array<{ stagingId: string; bandishId: string; previousStatus: 'pending' | 'needs_review' }>;
  error?: string;
}> {
  const { authorized, error, supabaseAdmin, user } = await authorizeAdmin();
  if (!authorized || !supabaseAdmin || !user) {
    return {
      success: false,
      approvedCount: 0,
      skippedCount: 0,
      skippedDuplicates: 0,
      skippedUncertain: 0,
      approvedMap: {},
      batchUndoEntries: [],
      error: error ?? "Unauthorized",
    };
  }

  const excludeDuplicates = options.excludeDuplicates !== false;
  const statuses = options.statusScope === 'pending' ? ['pending'] : ['pending', 'needs_review'];

  let query = supabaseAdmin
    .from('staging_bandishes')
    .select('*')
    .in('status', statuses)
    .order('pdf_page', { ascending: true })
    .order('item_index', { ascending: true });

  if (options.bookFilter && options.bookFilter !== 'all') {
    query = query.eq('book', options.bookFilter);
  }
  if (excludeDuplicates) {
    query = query.is('matched_bandish_id', null);
  }

  const { data: rows, error: fetchErr } = await query;
  if (fetchErr) {
    console.error("approveAllStagingBandishes fetch error:", fetchErr);
    return {
      success: false,
      approvedCount: 0,
      skippedCount: 0,
      skippedDuplicates: 0,
      skippedUncertain: 0,
      approvedMap: {},
      batchUndoEntries: [],
      error: formatFriendlyStagingError("load staged entries for bulk acceptance", fetchErr),
    };
  }

  const candidates = (rows || []) as StagingBandishRecord[];
  if (candidates.length === 0) {
    return {
      success: true,
      approvedCount: 0,
      skippedCount: 0,
      skippedDuplicates: 0,
      skippedUncertain: 0,
      approvedMap: {},
      batchUndoEntries: [],
    };
  }

  // Mirror client-side canonical fuzzy duplicate matching server-side so bulk accept never leaks duplicates
  const liveIndex: Array<{ titleKey: string; raagRaw: string; raagKey: string }> = [];
  if (excludeDuplicates) {
    let from = 0;
    const pageSize = 1000;
    while (true) {
      const { data: liveBatch } = await supabaseAdmin
        .from('bandishes')
        .select('title, raag')
        .range(from, from + pageSize - 1);
      const batchRows = (liveBatch || []) as Array<{ title: string | null; raag: string | null }>;
      for (const b of batchRows) {
        const raagRaw = (b.raag || "").toLowerCase().trim();
        liveIndex.push({
          titleKey: normalizeStagingTitleKey(b.title || ""),
          raagRaw,
          raagKey: normalizeStagingRaagKey(raagRaw),
        });
      }
      if (batchRows.length < pageSize) break;
      from += pageSize;
    }
  }

  const contributorName = user.user_metadata?.contributor_name || "Neil Lote";
  const nowIso = new Date().toISOString();

  const bandishesToInsert: Array<Record<string, unknown>> = [];
  const stagingUpdates: Array<{ stagingId: string; bandishId: string; previousStatus: 'pending' | 'needs_review' }> = [];
  const affectedBooks = new Set<string>();
  const affectedRaags = new Set<string>();
  let skippedCount = 0;
  let skippedDuplicates = 0;
  let skippedUncertain = 0;

  for (const row of candidates) {
    const title = (row.title || "").trim();
    const raag = (row.raag || "").trim();
    const taal = (row.taal || "").trim() ? normalizeTaal(row.taal) : "";
    const dev = (row.lyrics?.devanagari || "").trim();
    const eng = (row.lyrics?.english || "").trim();

    if (!title || !raag || !taal || !dev || !eng) {
      skippedCount++;
      continue;
    }

    if (options.publishImmediately && dev.includes("[?]")) {
      skippedUncertain++;
      skippedCount++;
      continue;
    }

    if (excludeDuplicates && matchesLiveBandishForDuplicate(title, raag, liveIndex)) {
      skippedDuplicates++;
      skippedCount++;
      continue;
    }

    const newId = crypto.randomUUID();
    const book = (row.book || "").trim() || null;

    bandishesToInsert.push({
      id: newId,
      title,
      raag,
      raag_ang: row.raag_ang ? String(row.raag_ang).trim() : null,
      taal,
      lay: normalizeLayArray(row.lay),
      composer: (row.composer || "").trim() || "unknown",
      tradition: normalizeTradition(row.tradition || "N/A"),
      book,
      lyrics: { devanagari: dev, english: eng },
      youtube_renditions: [],
      contributor: contributorName,
      is_published: options.publishImmediately,
      source_type: 'ocr',
      scan_image_url: row.scan_image_url ?? null,
      source_page: row.book_page ? String(row.book_page) : null,
    });

    // Also prevent duplicate inserts within the same batch
    if (excludeDuplicates) {
      const raagRaw = raag.toLowerCase().trim();
      liveIndex.push({
        titleKey: normalizeStagingTitleKey(title),
        raagRaw,
        raagKey: normalizeStagingRaagKey(raagRaw),
      });
    }

    stagingUpdates.push({
      stagingId: row.id,
      bandishId: newId,
      previousStatus: row.status === 'pending' ? 'pending' : 'needs_review',
    });
    if (book) affectedBooks.add(book);
    affectedRaags.add(raag);
  }

  if (bandishesToInsert.length === 0) {
    return {
      success: true,
      approvedCount: 0,
      skippedCount,
      skippedDuplicates,
      skippedUncertain,
      approvedMap: {},
      batchUndoEntries: [],
    };
  }

  // Insert in chunks of 50 to stay well within payload and timeout limits
  const chunkSize = 50;
  for (let i = 0; i < bandishesToInsert.length; i += chunkSize) {
    const slice = bandishesToInsert.slice(i, i + chunkSize);
    const { error: insertErr } = await supabaseAdmin.from('bandishes').insert(slice);
    if (insertErr) {
      console.error("approveAllStagingBandishes batch insert error:", insertErr);
      return {
        success: false,
        approvedCount: i,
        skippedCount,
        skippedDuplicates,
        skippedUncertain,
        approvedMap: {},
        batchUndoEntries: [],
        error: formatFriendlyStagingError(`bulk accept bandishes (stopped at row ${i + 1})`, insertErr),
      };
    }
  }

  // Mark each promoted staging row as approved with its live bandish ID
  const approvedMap: Record<string, string> = {};
  const updateChunks = 25;
  for (let i = 0; i < stagingUpdates.length; i += updateChunks) {
    const slice = stagingUpdates.slice(i, i + updateChunks);
    await Promise.all(
      slice.map(async ({ stagingId, bandishId }) => {
        approvedMap[stagingId] = bandishId;
        await supabaseAdmin
          .from('staging_bandishes')
          .update({
            status: 'approved',
            approved_bandish_id: bandishId,
            reviewed_at: nowIso,
          })
          .eq('id', stagingId);
      })
    );
  }

  if (options.publishImmediately) {
    const publishedUrls = bandishesToInsert.map(
      (b) => `https://bandish-wiki.vercel.app/bandish/${b.id}`
    );
    pingIndexNow(publishedUrls);
  }

  invalidatePublicCache('bandishes');
  revalidatePath('/');
  revalidatePath('/editor');
  revalidatePath('/editor/verify');
  revalidatePath('/raags');
  revalidatePath('/books');
  for (const book of affectedBooks) {
    const slug = book.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)+/g, "");
    if (slug) revalidatePath(`/book/${slug}`);
  }
  for (const raag of affectedRaags) {
    const slug = raag.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)+/g, "");
    if (slug) revalidatePath(`/raag/${slug}`);
  }

  return {
    success: true,
    approvedCount: bandishesToInsert.length,
    skippedCount,
    skippedDuplicates,
    skippedUncertain,
    approvedMap,
    batchUndoEntries: stagingUpdates,
  };
}

export async function undoBulkApproveStagingBandishes(
  entries: Array<{ stagingId: string; bandishId: string; previousStatus: 'pending' | 'needs_review' }>
): Promise<{ success: boolean; restoredCount: number; error?: string }> {
  const { authorized, error, supabaseAdmin } = await authorizeAdmin();
  if (!authorized || !supabaseAdmin) {
    return { success: false, restoredCount: 0, error: error ?? "Unauthorized" };
  }
  if (entries.length === 0) {
    return { success: true, restoredCount: 0 };
  }

  const bandishIds = entries.map((e) => e.bandishId);
  const chunkSize = 50;
  for (let i = 0; i < bandishIds.length; i += chunkSize) {
    const { error: delErr } = await supabaseAdmin
      .from('bandishes')
      .delete()
      .in('id', bandishIds.slice(i, i + chunkSize));
    if (delErr) {
      console.error("undoBulkApprove delete error:", delErr);
      return { success: false, restoredCount: 0, error: formatFriendlyStagingError("undo bulk acceptance", delErr) };
    }
  }

  const pendingIds = entries.filter((e) => e.previousStatus === 'pending').map((e) => e.stagingId);
  const needsReviewIds = entries.filter((e) => e.previousStatus === 'needs_review').map((e) => e.stagingId);

  if (pendingIds.length > 0) {
    await supabaseAdmin
      .from('staging_bandishes')
      .update({ status: 'pending', approved_bandish_id: null, reviewed_at: null })
      .in('id', pendingIds);
  }
  if (needsReviewIds.length > 0) {
    await supabaseAdmin
      .from('staging_bandishes')
      .update({ status: 'needs_review', approved_bandish_id: null, reviewed_at: null })
      .in('id', needsReviewIds);
  }

  invalidatePublicCache('bandishes');
  revalidatePath('/');
  revalidatePath('/editor');
  revalidatePath('/editor/verify');
  revalidatePath('/raags');
  revalidatePath('/books');
  return { success: true, restoredCount: entries.length };
}

export async function submitOcrCorrectionReport(
  bandishId: string,
  payload: {
    devanagari?: string;
    english?: string;
    notes: string;
    reporterName?: string;
    website?: string;
  }
): Promise<{ success: boolean; error?: string }> {
  // Honeypot guard against automated spam
  if (payload.website && payload.website.trim().length > 0) {
    return { success: true };
  }

  const trimmedNotes = (payload.notes || "").trim();
  const nextDevanagari = payload.devanagari?.trim();
  const nextEnglish = payload.english?.trim();

  if (!trimmedNotes && !nextDevanagari && !nextEnglish) {
    return {
      success: false,
      error: "Please describe the OCR error or edit at least one line of lyrics.",
    };
  }

  if (trimmedNotes.length > 2000 || (nextDevanagari && nextDevanagari.length > 8000) || (nextEnglish && nextEnglish.length > 8000)) {
    return {
      success: false,
      error: "Submission is too long. Please keep corrections concise.",
    };
  }

  const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  const { data: bandish, error: fetchError } = await supabaseAdmin
    .from("bandishes")
    .select("id, title, lyrics, source_type, is_published")
    .eq("id", bandishId)
    .single();

  if (fetchError || !bandish) {
    return { success: false, error: "Bandish not found." };
  }

  const auth = await getAuthenticatedUserWithRole();
  if (bandish.is_published === false && auth.role !== "admin") {
    return { success: false, error: "Bandish not found." };
  }

  const existingLyrics = (bandish.lyrics as { devanagari?: string; english?: string } | null) || {};
  const proposedLyrics = {
    devanagari: nextDevanagari !== undefined ? nextDevanagari : existingLyrics.devanagari || "",
    english: nextEnglish !== undefined ? nextEnglish : existingLyrics.english || "",
  };

  const reporterEmail = auth.user?.email || "ocr-report@bandish.wiki";
  const cleanReporterName = (payload.reporterName || "").trim().slice(0, 80);
  const reporterDisplayName =
    auth.user?.user_metadata?.contributor_name ||
    auth.user?.email?.split("@")[0] ||
    cleanReporterName ||
    "Community Reader";

  const { error: insertError } = await supabaseAdmin.from("contributions").insert([
    {
      type: "edit_bandish",
      status: "pending",
      target_id: bandish.id,
      title: bandish.title,
      data: {
        lyrics: proposedLyrics,
        source_type: "human",
      },
      original_data: {
        lyrics: existingLyrics,
        source_type: bandish.source_type || "ocr",
      },
      contributor_email: reporterEmail,
      contributor_name: reporterDisplayName,
      contributor_notes: trimmedNotes
        ? `[OCR Correction Report] ${trimmedNotes}`
        : "[OCR Correction Report] Suggested lyric correction from source scan.",
    },
  ]);

  if (insertError) {
    console.error("OCR correction report error:", insertError);
    return {
      success: false,
      error: "Could not submit your correction right now. Please try again shortly.",
    };
  }

  revalidatePath("/editor");
  return { success: true };
}

// ─── Integrated Role Applications (Contributor / Admin) ────────────────────

export interface RoleApplicationRecord {
  id: string;
  applicant_email: string;
  applicant_name: string;
  requested_role: "contributor" | "admin";
  musical_background: string;
  motivation: string;
  reference_links: string | null;
  status: "pending" | "approved" | "rejected";
  reviewer_email: string | null;
  reviewer_notes: string | null;
  created_at: string;
  reviewed_at: string | null;
}

export async function submitRoleApplication(payload: {
  requestedRole?: "contributor";
  applicantName: string;
  musicalBackground: string;
  motivation: string;
  referenceLinks?: string;
  website?: string;
}): Promise<{ success: boolean; error?: string; data?: RoleApplicationRecord }> {
  if (payload.website && payload.website.trim().length > 0) {
    return { success: true };
  }

  const auth = await getAuthenticatedUserWithRole();
  if (!auth.user?.email || !auth.supabaseAdmin) {
    return { success: false, error: "Please sign in first before applying to become an Editor." };
  }

  if (payload.requestedRole && payload.requestedRole !== "contributor") {
    return { success: false, error: "Administrator access is invite-only." };
  }
  if (auth.role === "admin") {
    return { success: false, error: "You already hold Administrator privileges." };
  }
  if (auth.role === "contributor") {
    return { success: false, error: "You already hold Editor (Contributor) privileges. Administrator access is invite-only." };
  }

  const requestedRole: "contributor" = "contributor";

  const applicantName = (payload.applicantName || "").trim();
  const musicalBackground = (payload.musicalBackground || "").trim();
  const motivation = (payload.motivation || "").trim();
  const referenceLinks = (payload.referenceLinks || "").trim() || null;

  if (applicantName.length < 2) {
    return { success: false, error: "Please enter your full name." };
  }
  if (musicalBackground.length < 15) {
    return { success: false, error: "Please share a brief overview of your Hindustani classical music background (at least 15 characters)." };
  }
  if (motivation.length < 15) {
    return { success: false, error: "Please tell us what you hope to contribute or help curate (at least 15 characters)." };
  }
  if (musicalBackground.length > 3000 || motivation.length > 3000 || (referenceLinks && referenceLinks.length > 1000)) {
    return { success: false, error: "One or more fields exceed the maximum length." };
  }

  const { data: existingPending } = await auth.supabaseAdmin
    .from("role_applications")
    .select("id, requested_role")
    .eq("applicant_email", auth.user.email)
    .eq("status", "pending")
    .limit(1);

  if (existingPending && existingPending.length > 0) {
    return {
      success: false,
      error: `You already have a pending ${existingPending[0].requested_role} application under review.`,
    };
  }

  const { data, error } = await auth.supabaseAdmin
    .from("role_applications")
    .insert([
      {
        applicant_email: auth.user.email,
        applicant_name: applicantName,
        requested_role: requestedRole,
        musical_background: musicalBackground,
        motivation,
        reference_links: referenceLinks,
        status: "pending",
      },
    ])
    .select()
    .single();

  if (error || !data) {
    console.error("submitRoleApplication error:", error);
    return { success: false, error: "Could not submit your application right now. Please try again." };
  }

  revalidatePath("/editor");
  return { success: true, data: data as RoleApplicationRecord };
}

export async function getMyRoleApplications(): Promise<{
  success: boolean;
  data: RoleApplicationRecord[];
  error?: string;
}> {
  const auth = await getAuthenticatedUserWithRole();
  if (!auth.user?.email || !auth.supabaseAdmin) {
    return { success: false, data: [], error: "Not authenticated." };
  }

  const { data, error } = await auth.supabaseAdmin
    .from("role_applications")
    .select("*")
    .eq("applicant_email", auth.user.email)
    .order("created_at", { ascending: false })
    .limit(5);

  if (error) {
    console.error("getMyRoleApplications error:", error);
    return { success: false, data: [], error: error.message };
  }

  return { success: true, data: (data as RoleApplicationRecord[]) || [] };
}

export async function getPendingRoleApplications(): Promise<{
  success: boolean;
  data: RoleApplicationRecord[];
  error?: string;
}> {
  const { authorized, error, supabaseAdmin } = await authorizeAdmin();
  if (!authorized || !supabaseAdmin) {
    return { success: false, data: [], error: error ?? "Unauthorized" };
  }

  const { data, error: dbErr } = await supabaseAdmin
    .from("role_applications")
    .select("*")
    .eq("status", "pending")
    .order("created_at", { ascending: false });

  if (dbErr) {
    console.error("getPendingRoleApplications error:", dbErr);
    return { success: false, data: [], error: dbErr.message };
  }

  return { success: true, data: (data as RoleApplicationRecord[]) || [] };
}

export async function approveRoleApplication(
  applicationId: string,
  reviewerNotes?: string
): Promise<{ success: boolean; error?: string }> {
  const { authorized, error, supabaseAdmin, user } = await authorizeAdmin();
  if (!authorized || !supabaseAdmin || !user?.email) {
    return { success: false, error: error ?? "Unauthorized" };
  }

  const { data: app, error: fetchErr } = await supabaseAdmin
    .from("role_applications")
    .select("*")
    .eq("id", applicationId)
    .single();

  if (fetchErr || !app) {
    return { success: false, error: "Application not found." };
  }

  const { error: editorErr } = await supabaseAdmin
    .from("editors")
    .upsert(
      {
        email: app.applicant_email,
        role: app.requested_role,
      },
      { onConflict: "email" }
    );

  if (editorErr) {
    console.error("approveRoleApplication editors upsert error:", editorErr);
    return { success: false, error: "Failed to grant role privileges." };
  }

  const { error: updateErr } = await supabaseAdmin
    .from("role_applications")
    .update({
      status: "approved",
      reviewer_email: user.email,
      reviewer_notes: reviewerNotes?.trim() || null,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", applicationId);

  if (updateErr) {
    console.error("approveRoleApplication status update error:", updateErr);
    return { success: false, error: "Role granted, but failed to update application status." };
  }

  revalidatePath("/editor");
  revalidatePath("/");
  return { success: true };
}

export async function denyRoleApplication(
  applicationId: string,
  reviewerNotes?: string
): Promise<{ success: boolean; error?: string }> {
  const { authorized, error, supabaseAdmin, user } = await authorizeAdmin();
  if (!authorized || !supabaseAdmin || !user?.email) {
    return { success: false, error: error ?? "Unauthorized" };
  }

  const { error: updateErr } = await supabaseAdmin
    .from("role_applications")
    .update({
      status: "rejected",
      reviewer_email: user.email,
      reviewer_notes: reviewerNotes?.trim() || null,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", applicationId);

  if (updateErr) {
    console.error("denyRoleApplication error:", updateErr);
    return { success: false, error: "Failed to reject application." };
  }

  revalidatePath("/editor");
  return { success: true };
}

// ─── Integrated Public Bandish Submission (Replaces External Google Form) ──

export async function submitPublicBandish(payload: {
  title: string;
  raag: string;
  raag_ang?: string;
  taal: string;
  lay: string[];
  composer: string;
  tradition?: string;
  book?: string;
  lyrics: { devanagari: string; english: string };
  submitterName?: string;
  submitterEmail?: string;
  notes?: string;
  website?: string;
}): Promise<{ success: boolean; error?: string }> {
  if (payload.website && payload.website.trim().length > 0) {
    return { success: true };
  }

  const title = (payload.title || "").trim();
  const raag = (payload.raag || "").trim();
  const taal = (payload.taal || "").trim();
  const devanagari = (payload.lyrics?.devanagari || "").trim();
  const english = (payload.lyrics?.english || "").trim();

  if (!title || !raag || !taal || (!devanagari && !english)) {
    return {
      success: false,
      error: "Please fill in the Title, Raag, Taal, and at least one lyrics field.",
    };
  }

  if (title.length > 200 || devanagari.length > 8000 || english.length > 8000) {
    return { success: false, error: "Submission exceeds maximum field length." };
  }

  const auth = await getAuthenticatedUserWithRole();
  if (!auth.user?.email) {
    return {
      success: false,
      error: "Please sign in to submit a bandish.",
    };
  }

  const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  const contributorEmail = auth.user.email;
  const contributorName =
    (payload.submitterName || "").trim() ||
    auth.user.user_metadata?.contributor_name ||
    auth.user.email.split("@")[0] ||
    "Community Contributor";

  const raagAng = (payload.raag_ang || "").trim() || null;

  const { error: insertErr } = await supabaseAdmin.from("contributions").insert([
    {
      type: "new_bandish",
      status: "pending",
      title,
      data: {
        title,
        raag,
        raag_ang: raagAng,
        taal: normalizeTaal(taal),
        lay: normalizeLayArray(payload.lay),
        composer: (payload.composer || "").trim() || "unknown",
        tradition: normalizeTradition(payload.tradition || "N/A"),
        book: (payload.book || "").trim() || null,
        lyrics: { devanagari, english },
        youtube_renditions: [],
        contributor: contributorName,
        source_type: "human",
      },
      contributor_email: contributorEmail,
      contributor_name: contributorName,
      contributor_notes: (payload.notes || "").trim() || "[Community Submission]",
    },
  ]);

  if (insertErr) {
    console.error("submitPublicBandish error:", insertErr);
    return { success: false, error: "Could not submit your bandish right now. Please try again shortly." };
  }

  revalidatePath("/editor");
  return { success: true };
}

// ─── Alternate Lyric Versions on a Bandish ─────────────────────────────────

export interface BandishLyricVersion {
  id: string;
  label: string;
  devanagari?: string | null;
  english?: string | null;
  taal?: string | null;
  lay?: string[] | null;
  composer?: string | null;
  tradition?: string | null;
  source_book?: string | null;
  source_page?: string | null;
  source_type?: "human" | "ocr" | null;
  scan_image_url?: string | null;
  notes?: string | null;
  contributor?: string | null;
  /** When false, this alternate version is visible only to admins (when Show unpublished drafts is on). Defaults to true. */
  is_published?: boolean;
}

export async function addBandishLyricVersion(
  bandishId: string,
  payload: {
    label: string;
    devanagari?: string;
    english?: string;
    source_book?: string;
    source_page?: string;
    notes?: string;
    is_published?: boolean;
  }
): Promise<{
  success: boolean;
  queued?: boolean;
  version?: BandishLyricVersion;
  error?: string;
}> {
  const { authorized, error, supabaseAdmin, user, role } = await authorizeContributorOrAdmin();
  if (!authorized || !supabaseAdmin || !user) {
    return { success: false, error: error ?? "Please sign in as an Editor or Admin to add a lyric version." };
  }

  const label = (payload.label || "").trim();
  const devanagari = (payload.devanagari || "").trim() || null;
  const english = (payload.english || "").trim() || null;
  const sourceBook = (payload.source_book || "").trim() || null;
  const sourcePage = (payload.source_page || "").trim() || null;
  const notes = (payload.notes || "").trim() || null;

  const isVersionPublished = role === "admin" ? payload.is_published !== false : true;

  if (label.length < 2 || label.length > 120) {
    return { success: false, error: "Please enter a version label (e.g. 'Agra Gharana' or 'Kramik Pustak Malika')." };
  }
  if (isVersionPublished && !devanagari && !english) {
    return { success: false, error: "Please provide Devanagari or English transliterated lyrics (or save as an Admin Draft)." };
  }

  const { data: existing, error: fetchErr } = await supabaseAdmin
    .from("bandishes")
    .select("*")
    .eq("id", bandishId)
    .single();

  if (fetchErr || !existing) {
    return { success: false, error: "Bandish not found." };
  }

  const contributorName =
    user.user_metadata?.contributor_name || user.email?.split("@")[0] || "Editor";
  const currentVersions: BandishLyricVersion[] = Array.isArray(existing.lyric_versions)
    ? (existing.lyric_versions as BandishLyricVersion[])
    : [];

  const newVersion: BandishLyricVersion = {
    id: crypto.randomUUID(),
    label,
    devanagari,
    english,
    source_book: sourceBook,
    source_page: sourcePage,
    scan_image_url: null,
    notes,
    contributor: contributorName,
    is_published: isVersionPublished,
  };

  const nextVersions = [...currentVersions, newVersion];

  if (role === "admin") {
    const { error: updateErr } = await supabaseAdmin
      .from("bandishes")
      .update({ lyric_versions: nextVersions })
      .eq("id", bandishId);

    if (updateErr) {
      console.error("addBandishLyricVersion error:", updateErr);
      return { success: false, error: updateErr.message };
    }

    invalidatePublicCache('bandishes');
    revalidatePath(`/bandish/${bandishId}`);
    return { success: true, queued: false, version: newVersion };
  }

  // Contributors queue an edit_bandish contribution for admin review
  const { error: contribErr } = await supabaseAdmin.from("contributions").insert([
    {
      type: "edit_bandish",
      status: "pending",
      target_id: bandishId,
      title: `${existing.title} — Alternate Lyric Version (${label})`,
      data: {
        ...existing,
        lyric_versions: nextVersions,
      },
      contributor_email: user.email || "contributor@bandish.wiki",
      contributor_name: contributorName,
      contributor_notes: notes || `Added alternate lyric version: ${label}`,
    },
  ]);

  if (contribErr) {
    console.error("addBandishLyricVersion contribution error:", contribErr);
    return { success: false, error: contribErr.message };
  }

  revalidatePath("/editor");
  return { success: true, queued: true, version: newVersion };
}

export async function updateBandishLyricVersion(
  bandishId: string,
  versionId: string,
  payload: {
    label: string;
    devanagari?: string;
    english?: string;
    source_book?: string;
    source_page?: string;
    notes?: string;
  }
): Promise<{ success: boolean; version?: BandishLyricVersion; error?: string }> {
  const { authorized, error, supabaseAdmin } = await authorizeAdmin();
  if (!authorized || !supabaseAdmin) {
    return { success: false, error: error ?? "Only administrators can edit existing lyric versions directly." };
  }

  const label = (payload.label || "").trim();
  const devanagari = (payload.devanagari || "").trim() || null;
  const english = (payload.english || "").trim() || null;
  const sourceBook = (payload.source_book || "").trim() || null;
  const sourcePage = (payload.source_page || "").trim() || null;
  const notes = (payload.notes || "").trim() || null;

  if (label.length < 2 || label.length > 120) {
    return { success: false, error: "Version label must be between 2 and 120 characters." };
  }
  if (!devanagari && !english) {
    return { success: false, error: "Please provide Devanagari or English transliterated lyrics." };
  }

  const { data: existing, error: fetchErr } = await supabaseAdmin
    .from("bandishes")
    .select("lyric_versions")
    .eq("id", bandishId)
    .single();

  if (fetchErr || !existing) {
    return { success: false, error: "Bandish not found." };
  }

  const currentVersions: BandishLyricVersion[] = Array.isArray(existing.lyric_versions)
    ? (existing.lyric_versions as BandishLyricVersion[])
    : [];

  let updatedVersion: BandishLyricVersion | undefined;
  const nextVersions = currentVersions.map((v) => {
    if (v.id !== versionId) return v;
    updatedVersion = {
      ...v,
      label,
      devanagari,
      english,
      source_book: sourceBook,
      source_page: sourcePage,
      notes,
    };
    return updatedVersion;
  });

  if (!updatedVersion) {
    return { success: false, error: "Lyric version not found." };
  }

  const { error: updateErr } = await supabaseAdmin
    .from("bandishes")
    .update({ lyric_versions: nextVersions })
    .eq("id", bandishId);

  if (updateErr) {
    console.error("updateBandishLyricVersion error:", updateErr);
    return { success: false, error: updateErr.message };
  }

  invalidatePublicCache('bandishes');
  revalidatePath(`/bandish/${bandishId}`);
  return { success: true, version: updatedVersion };
}

export async function deleteBandishLyricVersion(
  bandishId: string,
  versionId: string
): Promise<{ success: boolean; error?: string }> {
  const { authorized, error, supabaseAdmin } = await authorizeAdmin();
  if (!authorized || !supabaseAdmin) {
    return { success: false, error: error ?? "Only administrators can delete lyric versions." };
  }

  const { data: existing, error: fetchErr } = await supabaseAdmin
    .from("bandishes")
    .select("lyric_versions")
    .eq("id", bandishId)
    .single();

  if (fetchErr || !existing) {
    return { success: false, error: "Bandish not found." };
  }

  const currentVersions: BandishLyricVersion[] = Array.isArray(existing.lyric_versions)
    ? (existing.lyric_versions as BandishLyricVersion[])
    : [];
  const nextVersions = currentVersions.filter((v) => v.id !== versionId);

  const { error: updateErr } = await supabaseAdmin
    .from("bandishes")
    .update({ lyric_versions: nextVersions })
    .eq("id", bandishId);

  if (updateErr) {
    console.error("deleteBandishLyricVersion error:", updateErr);
    return { success: false, error: updateErr.message };
  }

  invalidatePublicCache('bandishes');
  revalidatePath(`/bandish/${bandishId}`);
  return { success: true };
}

// ─── Admin: Merge Duplicate / Variant Bandishes ────────────────────────────

export interface BandishMergeCandidate {
  id: string;
  title: string;
  raag: string;
  taal?: string | null;
  lay?: string[] | null;
  composer?: string | null;
  tradition?: string | null;
  book?: string | null;
  source_page?: string | null;
  source_type?: "human" | "ocr" | null;
  scan_image_url?: string | null;
  is_published?: boolean | null;
  contributor?: string | null;
  notes?: string | null;
  lyrics?: {
    devanagari?: string | null;
    english?: string | null;
  } | null;
  lyric_versions_count: number;
  renditions_count: number;
  similarityScore: number;
}

function tokenizeForSimilarity(text: string): Set<string> {
  const cleaned = text
    .toLowerCase()
    .replace(/[।॥.,!?;:'"()[\]{}\-–—/\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return new Set();
  const tokens = cleaned.split(" ").filter((t) => t.length >= 2);
  // Add consonant-skeleton variants for Roman tokens to catch spelling differences (e.g. samujhayo vs samajhaavore)
  const out = new Set<string>();
  for (const tok of tokens) {
    out.add(tok);
    if (/^[a-z]+$/.test(tok) && tok.length >= 4) {
      const skel = tok.replace(/[aeiou]+/g, "").slice(0, 4);
      if (skel.length >= 3) out.add(`~${skel}`);
    }
  }
  return out;
}

function computeCandidateSimilarity(
  anchor: { title?: string | null; lyrics?: { devanagari?: string | null; english?: string | null } | null },
  cand: { title?: string | null; lyrics?: { devanagari?: string | null; english?: string | null } | null }
): number {
  const anchorText = [
    anchor.title || "",
    (anchor.lyrics?.devanagari || "").slice(0, 180),
    (anchor.lyrics?.english || "").slice(0, 180),
  ].join(" ");
  const candText = [
    cand.title || "",
    (cand.lyrics?.devanagari || "").slice(0, 180),
    (cand.lyrics?.english || "").slice(0, 180),
  ].join(" ");

  const aSet = tokenizeForSimilarity(anchorText);
  const bSet = tokenizeForSimilarity(candText);
  if (aSet.size === 0 || bSet.size === 0) return 0;

  let overlap = 0;
  for (const tok of aSet) {
    if (bSet.has(tok)) overlap++;
  }
  const union = aSet.size + bSet.size - overlap;
  return union > 0 ? overlap / union : 0;
}

function extractRenditionKey(r: unknown): string | null {
  if (!r || typeof r !== "object") return null;
  const obj = r as { url?: string; youtube_url?: string; videoId?: string };
  if (obj.videoId && obj.videoId.trim()) return `vid:${obj.videoId.trim()}`;
  const rawUrl = (obj.url || obj.youtube_url || "").trim();
  if (!rawUrl) return null;
  const match = rawUrl.match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([A-Za-z0-9_-]{11})/);
  return match ? `vid:${match[1]}` : `url:${rawUrl.toLowerCase()}`;
}

export async function getBandishMergeCandidates(
  currentBandishId: string,
  searchQuery?: string
): Promise<{
  success: boolean;
  candidates?: BandishMergeCandidate[];
  error?: string;
}> {
  const { authorized, error, supabaseAdmin } = await authorizeAdmin();
  if (!authorized || !supabaseAdmin) {
    return { success: false, error: error ?? "Only administrators can merge bandishes." };
  }

  const { data: current, error: currErr } = await supabaseAdmin
    .from("bandishes")
    .select("id, title, raag, lyrics")
    .eq("id", currentBandishId)
    .single();

  if (currErr || !current) {
    return { success: false, error: "Current bandish not found." };
  }

  const selectCols =
    "id, title, raag, taal, lay, composer, tradition, book, source_page, source_type, scan_image_url, is_published, contributor, notes, lyrics, lyric_versions, youtube_renditions";

  const trimmedQuery = (searchQuery || "").trim();
  let rows: Array<Record<string, unknown>> = [];

  if (trimmedQuery.length >= 2) {
    const safePattern = `%${trimmedQuery.replace(/[,%()]/g, "")}%`;
    const { data, error: qErr } = await supabaseAdmin
      .from("bandishes")
      .select(selectCols)
      .neq("id", currentBandishId)
      .or(
        `title.ilike.${safePattern},raag.ilike.${safePattern},book.ilike.${safePattern},composer.ilike.${safePattern}`
      )
      .limit(80);

    if (qErr) {
      console.error("getBandishMergeCandidates search error:", qErr);
      return { success: false, error: qErr.message };
    }
    rows = (data as Array<Record<string, unknown>>) || [];
  } else {
    const raagTrimmed = (current.raag || "").trim();
    const queryBuilder = supabaseAdmin
      .from("bandishes")
      .select(selectCols)
      .neq("id", currentBandishId);

    const { data, error: qErr } = raagTrimmed
      ? await queryBuilder.ilike("raag", raagTrimmed).limit(160)
      : await queryBuilder.limit(60);

    if (qErr) {
      console.error("getBandishMergeCandidates raag lookup error:", qErr);
      return { success: false, error: qErr.message };
    }
    rows = (data as Array<Record<string, unknown>>) || [];
  }

  const currentLyrics = (current.lyrics as { devanagari?: string | null; english?: string | null } | null) || null;
  const currentRaagLower = (current.raag || "").trim().toLowerCase();

  const candidates: BandishMergeCandidate[] = rows.map((row) => {
    const rowLyrics = (row.lyrics as { devanagari?: string | null; english?: string | null; roman?: string | null } | null) || null;
    const normalizedLyrics = rowLyrics
      ? {
          devanagari: rowLyrics.devanagari ?? null,
          english: rowLyrics.english ?? rowLyrics.roman ?? null,
        }
      : null;
    const sim = computeCandidateSimilarity(
      { title: current.title as string, lyrics: currentLyrics },
      { title: row.title as string, lyrics: normalizedLyrics }
    );
    const sameRaagBonus =
      currentRaagLower &&
      String(row.raag || "").trim().toLowerCase() === currentRaagLower
        ? 0.05
        : 0;

    return {
      id: String(row.id),
      title: String(row.title || "Untitled"),
      raag: String(row.raag || ""),
      taal: (row.taal as string | null) ?? null,
      lay: Array.isArray(row.lay)
        ? (row.lay as string[])
        : typeof row.lay === "string" && row.lay.trim()
          ? [row.lay.trim()]
          : null,
      composer: (row.composer as string | null) ?? null,
      tradition: (row.tradition as string | null) ?? null,
      book: (row.book as string | null) ?? null,
      source_page: (row.source_page as string | null) ?? null,
      source_type: (row.source_type as "human" | "ocr" | null) ?? null,
      scan_image_url: (row.scan_image_url as string | null) ?? null,
      is_published: (row.is_published as boolean | null) ?? true,
      contributor: (row.contributor as string | null) ?? null,
      notes: (row.notes as string | null) ?? null,
      lyrics: normalizedLyrics,
      lyric_versions_count: Array.isArray(row.lyric_versions) ? row.lyric_versions.length : 0,
      renditions_count: Array.isArray(row.youtube_renditions) ? row.youtube_renditions.length : 0,
      similarityScore: Math.min(1, Number((sim + sameRaagBonus).toFixed(4))),
    };
  });

  candidates.sort((a, b) => {
    if (Math.abs(b.similarityScore - a.similarityScore) > 0.01) {
      return b.similarityScore - a.similarityScore;
    }
    const aPub = a.is_published !== false ? 1 : 0;
    const bPub = b.is_published !== false ? 1 : 0;
    if (bPub !== aPub) return bPub - aPub;
    return a.title.localeCompare(b.title);
  });

  return { success: true, candidates };
}

export async function mergeBandishes(payload: {
  targetId: string;
  sourceId: string;
  versionLabel: string;
  notes?: string;
  publishVersion?: boolean;
}): Promise<{
  success: boolean;
  targetBandish?: Record<string, unknown>;
  addedVersionId?: string;
  deletedSourceId?: string;
  error?: string;
}> {
  const { authorized, error, supabaseAdmin } = await authorizeAdmin();
  if (!authorized || !supabaseAdmin) {
    return { success: false, error: error ?? "Only administrators can merge bandishes." };
  }

  const targetId = (payload.targetId || "").trim();
  const sourceId = (payload.sourceId || "").trim();
  const versionLabel = (payload.versionLabel || "").trim();

  if (!targetId || !sourceId) {
    return { success: false, error: "Both a primary bandish and a bandish to merge are required." };
  }
  if (targetId === sourceId) {
    return { success: false, error: "Cannot merge a bandish into itself." };
  }
  if (versionLabel.length < 2 || versionLabel.length > 120) {
    return { success: false, error: "Please enter a version label between 2 and 120 characters." };
  }

  const [{ data: target, error: targetErr }, { data: source, error: sourceErr }] = await Promise.all([
    supabaseAdmin.from("bandishes").select("*").eq("id", targetId).single(),
    supabaseAdmin.from("bandishes").select("*").eq("id", sourceId).single(),
  ]);

  if (targetErr || !target) {
    return { success: false, error: "Primary (target) bandish not found." };
  }
  if (sourceErr || !source) {
    return { success: false, error: "Bandish to merge (source) not found." };
  }

  const sourceLyricsObj =
    (source.lyrics as { devanagari?: string | null; english?: string | null; roman?: string | null } | null) || null;
  const sourceDevanagari = (sourceLyricsObj?.devanagari || "").trim() || null;
  const sourceEnglish = (sourceLyricsObj?.english || sourceLyricsObj?.roman || "").trim() || null;
  const hasAnyLyrics = Boolean(sourceDevanagari || sourceEnglish);

  const sourceLay = normalizeLayArray(source.lay as string[] | string | null);
  const newVersionId = crypto.randomUUID();
  const mergedVersion: BandishLyricVersion = {
    id: newVersionId,
    label: versionLabel,
    devanagari: sourceDevanagari,
    english: sourceEnglish,
    taal: typeof source.taal === "string" && source.taal.trim() ? source.taal.trim() : null,
    lay: sourceLay.length > 0 ? sourceLay : null,
    composer:
      typeof source.composer === "string" && source.composer.trim()
        ? source.composer.trim()
        : null,
    tradition:
      typeof source.tradition === "string" && source.tradition.trim()
        ? source.tradition.trim()
        : null,
    source_book:
      typeof source.book === "string" && source.book.trim() ? source.book.trim() : null,
    source_page:
      typeof source.source_page === "string" && source.source_page.trim()
        ? source.source_page.trim()
        : null,
    source_type:
      source.source_type === "ocr" || source.source_type === "human"
        ? source.source_type
        : source.scan_image_url
          ? "ocr"
          : "human",
    scan_image_url:
      typeof source.scan_image_url === "string" && source.scan_image_url.trim()
        ? source.scan_image_url.trim()
        : null,
    notes:
      (payload.notes || "").trim() ||
      (typeof source.notes === "string" && source.notes.trim() ? source.notes.trim() : null),
    contributor:
      typeof source.contributor === "string" && source.contributor.trim()
        ? source.contributor.trim()
        : "The Bandish Wiki",
    is_published: hasAnyLyrics ? payload.publishVersion !== false : false,
  };

  // Preserve all existing alternate lyric versions on both target and source
  const targetVersions: BandishLyricVersion[] = Array.isArray(target.lyric_versions)
    ? (target.lyric_versions as BandishLyricVersion[])
    : [];
  const sourceVersions: BandishLyricVersion[] = Array.isArray(source.lyric_versions)
    ? (source.lyric_versions as BandishLyricVersion[])
    : [];

  const usedIds = new Set<string>([
    ...targetVersions.map((v) => v.id),
    newVersionId,
  ]);
  const carriedSourceVersions: BandishLyricVersion[] = sourceVersions.map((v) => {
    const id = v.id && !usedIds.has(v.id) ? v.id : crypto.randomUUID();
    usedIds.add(id);
    return { ...v, id };
  });

  const nextVersions: BandishLyricVersion[] = [
    ...targetVersions,
    mergedVersion,
    ...carriedSourceVersions,
  ];

  // Merge & deduplicate youtube_renditions so zero recordings are lost
  const targetRenditions = Array.isArray(target.youtube_renditions)
    ? (target.youtube_renditions as Array<Record<string, unknown>>)
    : [];
  const sourceRenditions = Array.isArray(source.youtube_renditions)
    ? (source.youtube_renditions as Array<Record<string, unknown>>)
    : [];

  const seenRenditionKeys = new Set<string>();
  const mergedRenditions: Array<Record<string, unknown>> = [];
  for (const r of [...targetRenditions, ...sourceRenditions]) {
    const key = extractRenditionKey(r);
    if (key) {
      if (seenRenditionKeys.has(key)) continue;
      seenRenditionKeys.add(key);
    }
    mergedRenditions.push(r);
  }

  // Step 1: Update target FIRST and confirm success before touching source
  const { data: updatedTarget, error: updateErr } = await supabaseAdmin
    .from("bandishes")
    .update({
      lyric_versions: nextVersions,
      youtube_renditions: mergedRenditions,
    })
    .eq("id", targetId)
    .select("*")
    .single();

  if (updateErr || !updatedTarget) {
    console.error("mergeBandishes update error:", updateErr);
    return {
      success: false,
      error: updateErr?.message || "Failed to update primary bandish.",
    };
  }

  // Step 2: Delete source row by exact ID now that target safely holds all merged content
  const { error: deleteErr } = await supabaseAdmin
    .from("bandishes")
    .delete()
    .eq("id", sourceId);

  if (deleteErr) {
    console.error("mergeBandishes delete error:", deleteErr);
    return {
      success: false,
      error: `Merged version was saved to "${target.title}", but removing the duplicate failed: ${deleteErr.message}`,
    };
  }

  invalidatePublicCache("bandishes");
  revalidatePath("/");
  revalidatePath("/raags");
  revalidatePath(`/bandish/${targetId}`);
  revalidatePath(`/bandish/${sourceId}`);

  const raagSlugs = new Set(
    [target.raag, source.raag]
      .filter((r): r is string => typeof r === "string" && r.trim().length > 0)
      .map((r) =>
        r
          .toLowerCase()
          .trim()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/(^-|-$)+/g, "")
      )
      .filter(Boolean)
  );
  for (const slug of raagSlugs) {
    revalidatePath(`/raag/${slug}`);
  }

  return {
    success: true,
    targetBandish: updatedTarget as Record<string, unknown>,
    addedVersionId: newVersionId,
    deletedSourceId: sourceId,
  };
}


export interface AdminNotificationSnapshot {
  pendingStagedCount: number;
  latestStagedId: string | null;
  latestStagedTitle: string | null;
  latestStagedBook: string | null;
  pendingContributionsCount: number;
  latestContributionId: string | null;
  latestContributionTitle: string | null;
  latestContributionType: string | null;
  pendingRoleAppsCount: number;
  latestRoleAppId: string | null;
  latestRoleAppName: string | null;
}

export async function getAdminNotificationSnapshot(): Promise<AdminNotificationSnapshot | null> {
  const { authorized, supabaseAdmin } = await authorizeAdmin();
  if (!authorized || !supabaseAdmin) {
    return null;
  }

  const [stagedRes, contribRes, roleAppRes] = await Promise.all([
    supabaseAdmin
      .from("staging_bandishes")
      .select("id, title, book, created_at", { count: "exact" })
      .in("status", ["pending", "needs_review"])
      .order("created_at", { ascending: false })
      .limit(1),
    supabaseAdmin
      .from("contributions")
      .select("id, title, type, created_at", { count: "exact" })
      .eq("status", "pending")
      .order("created_at", { ascending: false })
      .limit(1),
    supabaseAdmin
      .from("role_applications")
      .select("id, applicant_name, created_at", { count: "exact" })
      .eq("status", "pending")
      .order("created_at", { ascending: false })
      .limit(1),
  ]);

  const latestStaged = stagedRes.data?.[0] as
    | { id: string; title?: string | null; book?: string | null }
    | undefined;
  const latestContrib = contribRes.data?.[0] as
    | { id: string; title?: string | null; type?: string | null }
    | undefined;
  const latestRole = roleAppRes.data?.[0] as
    | { id: string; applicant_name?: string | null }
    | undefined;

  return {
    pendingStagedCount: stagedRes.count || 0,
    latestStagedId: latestStaged?.id ?? null,
    latestStagedTitle: latestStaged?.title ?? null,
    latestStagedBook: latestStaged?.book ?? null,
    pendingContributionsCount: contribRes.count || 0,
    latestContributionId: latestContrib?.id ?? null,
    latestContributionTitle: latestContrib?.title ?? null,
    latestContributionType: latestContrib?.type ?? null,
    pendingRoleAppsCount: roleAppRes.count || 0,
    latestRoleAppId: latestRole?.id ?? null,
    latestRoleAppName: latestRole?.applicant_name ?? null,
  };
}
