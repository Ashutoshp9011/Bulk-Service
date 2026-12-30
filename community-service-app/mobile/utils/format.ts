export function formatShortDate(isoOrLabel?: string | null): string {
  if (!isoOrLabel) return 'TBD';
  const parsed = new Date(isoOrLabel);
  if (Number.isNaN(parsed.getTime())) {
    return isoOrLabel;
  }
  return parsed.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  });
}

export function formatDateTimeLabel(isoOrLabel?: string | null): string {
  if (!isoOrLabel) return 'TBD';
  const parsed = new Date(isoOrLabel);
  if (Number.isNaN(parsed.getTime())) {
    return isoOrLabel;
  }
  return parsed.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatRelativeTimeRemaining(isoOrLabel?: string | null): string {
  if (!isoOrLabel) return 'Soon';
  const parsed = new Date(isoOrLabel);
  if (Number.isNaN(parsed.getTime())) {
    return isoOrLabel;
  }
  const diffMs = parsed.getTime() - Date.now();
  if (diffMs <= 0) return 'Closed';
  const totalHours = Math.floor(diffMs / (1000 * 60 * 60));
  if (totalHours < 24) {
    return `${Math.max(1, totalHours)}h`;
  }
  const days = Math.ceil(totalHours / 24);
  return `${days}d`;
}

export function formatTimeWindow(startsAt?: string | null, endsAt?: string | null): string {
  if (!startsAt || !endsAt) return 'Time TBD';
  const start = new Date(startsAt);
  const end = new Date(endsAt);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return `${startsAt} - ${endsAt}`;
  }
  const startLabel = start.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const endLabel = end.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  return `${startLabel} – ${endLabel}`;
}

export function formatInrFromPaise(paise?: number | null): string {
  if (typeof paise !== 'number' || Number.isNaN(paise)) return 'Unavailable';
  const inr = Math.round(paise / 100);
  return `₹${inr.toLocaleString('en-IN')}`;
}
