export const GYM_LOGO_SRC = '/assets/aistudio/gym_logo_1.1_02fabaa8.PNG';

interface GymLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  alt?: string;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<GymLogoProps['size']>, string> = {
  sm: 'h-7 w-7',
  md: 'h-9 w-9',
  lg: 'h-11 w-11',
  xl: 'h-14 w-14',
};

export function GymLogo({
  size = 'md',
  alt = 'Fit Garage Gym',
  className = '',
}: GymLogoProps) {
  return (
    <img
      src={GYM_LOGO_SRC}
      alt={alt}
      referrerPolicy="no-referrer"
      className={`${SIZE_CLASSES[size]} object-contain shrink-0 select-none drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)] ${className}`}
    />
  );
}
