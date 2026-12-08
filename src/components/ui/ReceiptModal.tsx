import { useEffect, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { Modal } from './Modal.tsx';
import { apiRequest, formatCurrency, formatDateTime } from '../../lib/api.ts';

interface ReceiptModalProps {
  paymentId: number | null;
  onClose: () => void;
}

export function ReceiptModal({ paymentId, onClose }: ReceiptModalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [data, setData] = useState<{ receipt: any; gym: any } | null>(null);

  useEffect(() => {
    if (!paymentId) {
      setData(null);
      return;
    }
    setLoading(true);
    setError('');
    apiRequest<{ receipt: any; gym: any }>(`/api/payments/${paymentId}/receipt`)
      .then(setData)
      .catch((err) => setError(err.message || 'Unable to load receipt.'))
      .finally(() => setLoading(false));
  }, [paymentId]);

  function escapeHtml(val: unknown): string {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function handleDownloadHtmlReceipt() {
    if (!data) return;
    const { receipt, gym } = data;
    const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>Receipt ${escapeHtml(receipt.receipt_number)} - ${escapeHtml(gym.name)}</title>
<style>
  body { font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background:#101314; color:#f2f2ec; padding:40px; }
  .card { max-width:640px; margin:0 auto; background:#191e20; border:1px solid #2a3134; border-radius:12px; padding:32px; }
  h1 { margin:0 0 4px; font-size:28px; color:#f2f2ec; }
  .muted { color:#9da5a8; font-size:13px; }
  .row { display:flex; justify-content:space-between; padding:10px 0; border-bottom:1px solid #2a3134; font-size:14px; }
  .total { font-size:20px; font-weight:700; color:#f2f2ec; margin-top:16px; display:flex; justify-content:space-between; }
  .accent { color:#c7f36b; font-weight:700; letter-spacing:0.06em; }
</style>
</head>
<body>
  <div class="card">
    <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:24px;">
      <div>
        <h1>${escapeHtml(gym.name)}</h1>
        <div class="muted">${escapeHtml(gym.address)}</div>
        <div class="muted">${escapeHtml(gym.phone)} · ${escapeHtml(gym.email)}</div>
      </div>
      <div style="text-align:right;">
        <div class="accent">PAYMENT RECEIPT</div>
        <div style="font-family:monospace;font-size:15px;margin-top:4px;">${escapeHtml(receipt.receipt_number)}</div>
      </div>
    </div>
    <div class="row"><span class="muted">Member</span><span>${escapeHtml(receipt.member_name)} (${escapeHtml(receipt.member_code)})</span></div>
    <div class="row"><span class="muted">Email</span><span>${escapeHtml(receipt.member_email)}</span></div>
    <div class="row"><span class="muted">Membership Plan</span><span>${escapeHtml(receipt.plan_name || 'Gym Payment')}</span></div>
    <div class="row"><span class="muted">Payment Method</span><span>${escapeHtml(receipt.method)}</span></div>
    <div class="row"><span class="muted">Transaction Ref</span><span style="font-family:monospace;">${escapeHtml(receipt.transaction_ref)}</span></div>
    <div class="row"><span class="muted">Status</span><span>${escapeHtml(receipt.status)}</span></div>
    <div class="row"><span class="muted">Date</span><span>${escapeHtml(formatDateTime(receipt.paid_at))}</span></div>
    <div class="total"><span>Amount Paid</span><span>${escapeHtml(formatCurrency(receipt.amount, gym.currencySymbol))}</span></div>
  </div>
</body>
</html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${receipt.receipt_number}.html`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <Modal
      open={Boolean(paymentId)}
      onClose={onClose}
      title="Payment Receipt"
      subtitle={data ? `Receipt #${data.receipt.receipt_number}` : undefined}
      maxWidth="lg"
    >
      {loading && <p className="text-sm text-zinc-400 py-8 text-center">Loading receipt...</p>}
      {error && <p className="text-sm text-red-400 py-6 text-center">{error}</p>}
      {data && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-zinc-800">
            <div>
              <h3 className="font-display text-2xl font-bold text-white">{data.gym.name}</h3>
              <p className="text-xs text-zinc-400 mt-1">{data.gym.address}</p>
              <p className="text-xs text-zinc-400">
                {data.gym.phone} · {data.gym.email}
              </p>
            </div>
            <div className="text-left sm:text-right">
              <div className="text-xs font-semibold text-[#C7F36B]">Official Receipt</div>
              <div className="font-mono text-sm text-[#F2F2EC] mt-0.5 tabular-nums">
                {data.receipt.receipt_number}
              </div>
              <div className="text-xs text-zinc-400 mt-0.5 tabular-nums">
                {formatDateTime(data.receipt.paid_at)}
              </div>
            </div>
          </div>

          <div className="divide-y divide-[#2A3134] text-sm">
            <div className="py-2.5 flex justify-between gap-4">
              <span className="text-zinc-400">Member</span>
              <span className="text-[#F2F2EC] font-medium">
                {data.receipt.member_name} · <span className="font-mono">{data.receipt.member_code}</span>
              </span>
            </div>
            <div className="py-2.5 flex justify-between gap-4">
              <span className="text-zinc-400">Plan / Item</span>
              <span className="text-[#F2F2EC]">{data.receipt.plan_name || 'Direct Gym Payment'}</span>
            </div>
            <div className="py-2.5 flex justify-between gap-4">
              <span className="text-zinc-400">Method</span>
              <span className="text-[#F2F2EC]">{data.receipt.method}</span>
            </div>
            <div className="py-2.5 flex justify-between gap-4">
              <span className="text-zinc-400">Transaction Reference</span>
              <span className="font-mono text-xs text-zinc-200">{data.receipt.transaction_ref}</span>
            </div>
            <div className="py-2.5 flex justify-between gap-4">
              <span className="text-zinc-400">Payment Status</span>
              <span className="text-[#C7F36B] font-medium">{data.receipt.status}</span>
            </div>
            {data.receipt.notes && (
              <div className="py-2.5 flex justify-between gap-4">
                <span className="text-zinc-400">Notes</span>
                <span className="text-zinc-300 text-right">{data.receipt.notes}</span>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between pt-4 border-t border-[#2A3134]">
            <span className="text-sm font-medium text-zinc-300">Total Paid</span>
            <span className="font-mono text-2xl font-bold text-[#F2F2EC] tabular-nums">
              {formatCurrency(data.receipt.amount, data.gym.currencySymbol)}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 pt-2 no-print">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#F2F2EC] bg-[#101314] border border-[#2A3134] rounded-lg hover:border-[#4A5559] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              Print
            </button>
            <button
              type="button"
              onClick={handleDownloadHtmlReceipt}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-[#101314] bg-[#C7F36B] rounded-lg hover:bg-[#D5F883] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Download Receipt
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
