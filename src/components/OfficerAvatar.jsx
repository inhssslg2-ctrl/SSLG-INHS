import { useState } from 'react';
import {
  getOfficerBadgeVariant,
  getOfficerInitials,
  hasOfficerPhoto,
  normalizeOfficerImage,
} from '../utils/officers';

/**
 * Render an officer's portrait photo or a styled initials avatar fallback
 * when no photo is provided or the image fails to load.
 */
export default function OfficerAvatar({
  officer,
  className = '',
  variant = 'portrait',
}) {
  const [failedSrc, setFailedSrc] = useState('');

  const hasPhoto = hasOfficerPhoto(officer?.image_path);
  const src = hasPhoto ? normalizeOfficerImage(officer?.image_path) : '';
  const showImage = Boolean(hasPhoto && src && failedSrc !== src);

  if (showImage) {
    return (
      <img
        src={src}
        alt={`${officer?.full_name || 'SSLG Officer'} - ${officer?.position || 'Officer'}`}
        loading="eager"
        decoding="async"
        className={className || undefined}
        onError={() => setFailedSrc(src)}
      />
    );
  }

  const badgeVariant = getOfficerBadgeVariant(officer?.position);
  const initials = getOfficerInitials(officer?.full_name);

  return (
    <div
      className={`officer-avatar-fallback is-${badgeVariant} is-${variant}${
        className ? ` ${className}` : ''
      }`}
      aria-label={`${officer?.full_name || 'SSLG Officer'} initials`}
    >
      <span>{initials}</span>
    </div>
  );
}
