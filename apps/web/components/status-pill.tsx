import { Icon, type IconName } from '@/components/icon';
import type { StatusTone } from '@/lib/order-status';

const toneStyles: Record<
  StatusTone,
  { bg: string; text: string; dot: IconName }
> = {
  muted: { bg: 'bg-[#f4f7fb]', text: 'text-[#526173]', dot: 'dot-muted' },
  amber: { bg: 'bg-[#fff3d9]', text: 'text-[#755000]', dot: 'dot-amber' },
  green: { bg: 'bg-[#e8f6ee]', text: 'text-[#236141]', dot: 'dot-green' },
  red: { bg: 'bg-[#fdeef0]', text: 'text-[#9e2134]', dot: 'dot-red' },
  blue: { bg: 'bg-[#eaf4ff]', text: 'text-[#005db8]', dot: 'dot-blue' },
};

export function StatusPill({
  label,
  tone,
}: {
  label: string;
  tone: StatusTone;
}) {
  const style = toneStyles[tone];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.25 py-1 ${style.bg}`}
    >
      <Icon name={style.dot} alt="" />
      <span className={`text-xs font-semibold leading-4.5 ${style.text}`}>
        {label}
      </span>
    </span>
  );
}
