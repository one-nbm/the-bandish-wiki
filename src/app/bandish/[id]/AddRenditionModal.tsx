"use client";

import React from "react";
import { UserRole } from "@/app/actions";
import RenditionFormModal, { BandishSummary } from "./RenditionFormModal";

interface AddRenditionModalProps {
  bandish: BandishSummary;
  userRole?: UserRole;
  triggerVariant?: "icon" | "pill";
}

export default function AddRenditionModal({
  bandish,
  userRole = "admin",
  triggerVariant = "icon",
}: AddRenditionModalProps) {
  return (
    <RenditionFormModal
      mode="add"
      bandish={bandish}
      userRole={userRole}
      triggerVariant={triggerVariant}
    />
  );
}
