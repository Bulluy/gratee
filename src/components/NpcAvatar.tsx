import React, { useState } from 'react';

interface NpcAvatarProps {
  username: string;
  avatarUrl?: string;
  fallbackBg?: string;
  size?: number;
}

export const NpcAvatar: React.FC<NpcAvatarProps> = ({
  username,
  avatarUrl,
  fallbackBg = '#3b4252',
  size = 36,
}) => {
  const [failed, setFailed] = useState(false);
  const clean = username.replace(/^@/, '').trim();
  const initials = (clean.slice(0, 2) || 'TA').toUpperCase();

  if (avatarUrl && !failed) {
    return (
      <img
        src={avatarUrl}
        alt={`Avatar ${username}`}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        style={{ width: size, height: size }}
        className="rounded-full object-cover border border-[#e5a93c]/60 shrink-0"
      />
    );
  }

  return (
    <div
      style={{ width: size, height: size, backgroundColor: fallbackBg }}
      className="rounded-full border border-[#e5a93c]/60 flex items-center justify-center font-semibold text-[#f4ece0] text-xs shrink-0"
      aria-label={`Avatar ${username}`}
    >
      {initials}
    </div>
  );
};
