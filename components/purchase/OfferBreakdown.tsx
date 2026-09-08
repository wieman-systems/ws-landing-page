import { formatUsd } from '@/lib/product';

type LineItem = { id: 'software' | 'assistance'; amountCents: number };

/** Offer data only. Historical receipts must use their frozen order snapshot. */
export default function OfferBreakdown({ items }: { items: readonly LineItem[] }) {
  return <span>{items.map((item, index) => <span key={item.id}>
    {index > 0 && ' + '}{formatUsd(item.amountCents)} {item.id === 'software' ? 'software download' : 'optional setup help'}
  </span>)}</span>;
}
