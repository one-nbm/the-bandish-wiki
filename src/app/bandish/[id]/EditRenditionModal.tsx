"use client";

import React from "react";
import RenditionFormModal, {
  BandishRendition,
  BandishSummary,
} from "./RenditionFormModal";

interface EditRenditionModalProps {
  bandish: BandishSummary;
  rendition?: BandishRendition;
  index?: number;
}

export default function EditRenditionModal({
  bandish,
  rendition,
  index,
}: EditRenditionModalProps) {
  const targetRendition =
    rendition ??
    (typeof index === "number" ? bandish.youtube_renditions?.[index] : undefined);

  if (!targetRendition) return null;

  return (
    <RenditionFormModal
      mode="edit"
      bandish={bandish}
      userRole="admin"
      initialRendition={targetRendition}
    />
  );
}
