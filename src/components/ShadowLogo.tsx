/**
 * Logo oficial de SHADOW (fantasma de red/circuitos). Se usan los archivos
 * originales de marca sin alterarlos: /public/shadow-mark.png (isotipo),
 * /public/shadow-logo-horizontal.png y /public/shadow-logo-vertical.png.
 * Las partes blancas exigen fondo oscuro. Para cambiar el logo, reemplaza
 * esos archivos (mismo nombre) o pasa `src`.
 */
type Variant = 'mark' | 'horizontal' | 'vertical';

const SOURCES: Record<Variant, { src: string; ratio: number }> = {
  mark: { src: '/shadow-mark.png', ratio: 260 / 336 },
  horizontal: { src: '/shadow-logo-horizontal.png', ratio: 1064 / 336 },
  vertical: { src: '/shadow-logo-vertical.png', ratio: 933 / 904 },
};

interface Props {
  variant?: Variant;
  /** Alto en px; el ancho se calcula con la proporción real del archivo. */
  height?: number;
  className?: string;
  src?: string;
}

export function ShadowLogo({ variant = 'mark', height = 32, className, src }: Props) {
  const s = SOURCES[variant];
  return (
    <img
      src={src ?? s.src}
      alt="SHADOW"
      height={height}
      width={Math.round(height * s.ratio)}
      className={className}
      style={{ height, width: 'auto', display: 'block' }}
      draggable={false}
      decoding="async"
    />
  );
}
