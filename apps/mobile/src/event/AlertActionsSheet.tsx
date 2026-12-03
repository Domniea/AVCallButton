import React, { useMemo } from "react";

import { BaseBottomSheet } from "../../components/BaseBottomSheet";

export type AlertActionsTarget = {
  id: string;
  roomName?: string;
  showClaim: boolean;
  backupAgain: boolean;
};

type AlertActionsSheetProps = {
  target: AlertActionsTarget | null;
  busy: boolean;
  onClose: () => void;
  onClaim: (alertId: string) => void;
  onBackup: (alertId: string) => void;
  onResolve: (alertId: string) => void;
  onOpenRoom?: (alertId: string) => void;
};

/** Shared Claim / Need backup / Resolve / Open menu for alert rows. */
export function AlertActionsSheet({
  target,
  busy,
  onClose,
  onClaim,
  onBackup,
  onResolve,
  onOpenRoom,
}: AlertActionsSheetProps) {
  const items = useMemo(() => {
    if (!target) return [];
    const rows = [];
    if (target.showClaim) {
      rows.push({
        key: "claim",
        label: "Claim",
        subtitle: "Take ownership so others know you’re on it",
        icon: "hand-left-outline" as const,
        isDisabled: busy,
        onPress: () => onClaim(target.id),
      });
    }
    rows.push({
      key: "backup",
      label: target.backupAgain ? "Backup again" : "Need backup",
      subtitle: "Page coverage peers and event leads",
      icon: "people-outline" as const,
      isDisabled: busy,
      onPress: () => onBackup(target.id),
    });
    rows.push({
      key: "resolve",
      label: "Resolve",
      subtitle: "Mark this request done",
      icon: "checkmark-circle-outline" as const,
      isDisabled: busy,
      onPress: () => onResolve(target.id),
    });
    if (onOpenRoom) {
      rows.push({
        key: "open",
        label: "Room docs & coverage",
        subtitle: "Schematics, files, and who’s assigned",
        icon: "folder-open-outline" as const,
        isDisabled: busy,
        onPress: () => onOpenRoom(target.id),
      });
    }
    return rows;
  }, [busy, onBackup, onClaim, onOpenRoom, onResolve, target]);

  return (
    <BaseBottomSheet
      isOpen={target != null}
      onClose={onClose}
      title={target?.roomName ? `Alert · ${target.roomName}` : "Alert actions"}
      subtitle="Claim takes ownership. Need backup pages peers and leads."
      variant="chooser"
      showCancel={false}
      items={items}
    />
  );
}
