"use client";

import { useEffect } from "react";
import { syncEmergencyCard } from "@/lib/offline/emergency-card";
import { createClient } from "@/lib/supabase/client";

// Refreshes the offline emergency cards once per full page load while signed
// in, and again when the selected person changes (Phase 10), so /emergency
// shows them first offline. Covers accounts created before Phase 2 and edits
// made on other devices. Renders nothing; failures are logged inside
// syncEmergencyCard().
export function EmergencyCardSync({ selectedProfileId = null }: { selectedProfileId?: string | null }) {
  useEffect(() => {
    void syncEmergencyCard(createClient(), { selectedProfileId });
  }, [selectedProfileId]);
  return null;
}
