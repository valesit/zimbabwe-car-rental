import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { formatDailyRateUsd } from '@/lib/money';

function displayDate(value: string): string {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export default async function BookingConfirmationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: booking, error } = await supabase
    .from('bookings')
    .select(
      `
      id, start_date, end_date, status, total_amount_usd, payment_status,
      include_pickup_dropoff, pickup_dropoff_fee_usd, refundable_deposit_charged_usd,
      cars (id, make, model, year, location_city)
    `,
    )
    .eq('id', id)
    .eq('renter_id', user.id)
    .maybeSingle();

  if (error || !booking) notFound();

  const rawCar = booking.cars;
  const car = (Array.isArray(rawCar) ? rawCar[0] : rawCar) as {
    id: string;
    make: string;
    model: string;
    year: number;
    location_city: string;
  } | null;

  const isPaid = booking.payment_status === 'paid';
  const isConfirmed = booking.status === 'confirmed' || booking.status === 'completed';
  const isCancelled = booking.status === 'cancelled';

  const heading = isCancelled
    ? 'Booking cancelled'
    : isConfirmed
      ? 'Booking confirmed'
      : isPaid
        ? 'Payment received'
        : 'Booking details';

  const description = isCancelled
    ? 'This reservation is marked as cancelled. Contact support if you have a question about the booking or payment.'
    : isConfirmed
      ? 'Your booking is confirmed. Review your dates and collection details below.'
      : isPaid
        ? 'Your payment has been recorded. Your booking is awaiting confirmation.'
        : 'Your booking has been saved. Review the status below and contact support if you need help.';

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:py-14">
      <div className="rounded-2xl bg-white px-6 py-8 shadow-[0_18px_50px_-38px_rgba(15,23,42,0.3)] sm:px-9 sm:py-10">
        <div className="flex items-start gap-4">
          <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full ${isCancelled ? 'bg-slate-100 text-slate-600' : isPaid ? 'bg-[#dceee4] text-[#176447]' : 'bg-amber-50 text-amber-800'}`}>
            {isCancelled ? (
              <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeWidth="2" strokeLinecap="round" d="M6 6l12 12M18 6L6 18" />
              </svg>
            ) : (
              <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" d="M5 12l4 4L19 6" />
              </svg>
            )}
          </div>
          <div className="min-w-0">
            <h1 className="font-display text-3xl font-medium tracking-[-0.03em] text-slate-950 sm:text-4xl">
              {heading}
            </h1>
            <p className="mt-3 text-sm leading-6 text-[#52635a]">{description}</p>
          </div>
        </div>

        <div className="mt-7 flex flex-wrap gap-3 border-y border-[#e5ebe6] py-4 text-xs font-semibold">
          <span className="rounded-full bg-[#f0f6f2] px-3 py-1.5 capitalize text-[#176447]">
            Booking: {booking.status}
          </span>
          <span className={`rounded-full px-3 py-1.5 ${isPaid ? 'bg-[#f0f6f2] text-[#176447]' : 'bg-amber-50 text-amber-800'}`}>
            Payment: {isPaid ? 'Paid' : 'Not marked paid'}
          </span>
        </div>

        <div className="mt-6">
          <p className="text-xs font-medium text-[#52635a]">Booking reference</p>
          <p className="mt-1 text-sm font-semibold tracking-wide text-[#173d2e]">{String(booking.id).slice(0, 8).toUpperCase()}</p>
          <h2 className="font-display mt-6 text-2xl font-medium text-slate-950">
            {car ? `${car.make} ${car.model}` : 'Your rental'}
          </h2>
          {car ? (
            <p className="mt-1 text-sm text-[#52635a]">{car.year} · {car.location_city}</p>
          ) : null}
        </div>

        <dl className="mt-6 grid grid-cols-2 gap-5 border-t border-[#e5ebe6] pt-6">
          <div>
            <dt className="text-xs font-medium text-[#52635a]">Pick-up</dt>
            <dd className="mt-1 text-sm font-semibold text-[#173d2e]">{displayDate(booking.start_date)}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[#52635a]">Return</dt>
            <dd className="mt-1 text-sm font-semibold text-[#173d2e]">{displayDate(booking.end_date)}</dd>
          </div>
        </dl>

        <div className="mt-6 space-y-3 border-t border-[#e5ebe6] pt-6 text-sm">
          {Number(booking.pickup_dropoff_fee_usd ?? 0) > 0 ? (
            <div className="flex justify-between gap-4 text-[#52635a]">
              <span>Pick-up and drop-off service</span>
              <span className="font-medium text-[#173d2e]">{formatDailyRateUsd(Number(booking.pickup_dropoff_fee_usd))}</span>
            </div>
          ) : null}
          {Number(booking.refundable_deposit_charged_usd ?? 0) > 0 ? (
            <div className="flex justify-between gap-4 text-[#52635a]">
              <span>Refundable deposit</span>
              <span className="font-medium text-[#173d2e]">{formatDailyRateUsd(Number(booking.refundable_deposit_charged_usd))}</span>
            </div>
          ) : null}
          <div className="flex flex-wrap items-baseline justify-between gap-3 pt-3">
            <span className="font-semibold text-slate-900">{isPaid ? 'Total paid' : 'Booking total'}</span>
            <span className="font-display text-2xl font-medium text-emerald-900">
              {formatDailyRateUsd(Number(booking.total_amount_usd))}
            </span>
          </div>
        </div>

        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Link href={`/dashboard/bookings/${booking.id}`} className="rcc-primary-action flex-1 rounded-xl">
            View booking details
          </Link>
          <Link href="/support" className="inline-flex min-h-14 flex-1 items-center justify-center rounded-xl border border-[#c9d9ce] px-5 text-sm font-semibold text-emerald-900 hover:bg-[#f0f6f2]">
            Contact support
          </Link>
        </div>
      </div>
      <Link href="/dashboard/bookings" className="mt-6 inline-flex min-h-11 items-center text-sm font-semibold text-emerald-800 hover:underline">
        All my bookings
      </Link>
    </div>
  );
}
