import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { BookingForm } from '@/components/BookingForm';
import { CarReviews } from '@/components/CarReviews';
import { getCarTypeLabel } from '@/types/database';
import { formatDailyRateUsd } from '@/lib/money';
import { carListingImageUrl } from '@/lib/carImages';
import { buildBlockedSet, computeNextOpenDay, horizonEndIso } from '@/lib/availability';

export const revalidate = 60;

type CarDetailSearchParams = {
  start?: string;
  end?: string;
  city?: string;
  type?: string;
};

export default async function CarDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<CarDetailSearchParams>;
}) {
  const { id } = await params;
  const search = searchParams instanceof Promise ? await searchParams : searchParams;
  const requestedStart = search?.start;
  const requestedEnd = search?.end;

  const fleetParams = new URLSearchParams();
  if (requestedStart) fleetParams.set('start', requestedStart);
  if (requestedEnd) fleetParams.set('end', requestedEnd);
  if (search?.city) fleetParams.set('city', search.city);
  if (search?.type) fleetParams.set('type', search.type);
  const fleetQuery = fleetParams.toString();
  const fleetHref = `/listings${fleetQuery ? `?${fleetQuery}` : ''}`;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: car, error } = await supabase
    .from('cars')
    .select(
      `
      id, make, model, year, car_type, location_city, location_detail,
      daily_rate_usd, refundable_deposit_usd, image_urls, description, is_active
    `,
    )
    .eq('id', id)
    .single();

  if (error || !car || !car.is_active) notFound();

  const today = new Date().toISOString().slice(0, 10);
  const horizonEnd = horizonEndIso(today);
  const { data: availability } = await supabase
    .from('car_availability')
    .select('available_date, is_available')
    .eq('car_id', id)
    .gte('available_date', today)
    .lte('available_date', horizonEnd)
    .order('available_date', { ascending: true });

  const blocked = buildBlockedSet(availability ?? []);
  const nextAvailableDate = computeNextOpenDay(today, horizonEnd, blocked);

  const { data: bookingIds } = await supabase
    .from('bookings')
    .select('id')
    .eq('car_id', id)
    .eq('status', 'completed');
  const ids = (bookingIds ?? []).map((booking) => booking.id);
  const { data: reviews } = ids.length > 0
    ? await supabase
        .from('reviews')
        .select(`
          id, rating, comment, created_at,
          reviewer:reviewer_id (display_name)
        `)
        .in('booking_id', ids)
        .order('created_at', { ascending: false })
        .limit(10)
    : { data: [] };

  const imageUrls: string[] = Array.isArray(car.image_urls)
    ? (car.image_urls as string[]).filter((url): url is string => typeof url === 'string' && url.length > 0)
    : [];
  const heroImage = carListingImageUrl({
    image_urls: imageUrls,
    car_type: car.car_type,
  });
  const extraImages: string[] = imageUrls.filter((url) => url !== heroImage).slice(0, 2);

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#f7f8f5]">
      <div className="mx-auto max-w-7xl px-4 pb-16 pt-8 sm:px-6 sm:pt-10 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Link
            href={fleetHref}
            className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-800 transition hover:text-emerald-950"
          >
            <span aria-hidden>←</span> Back to fleet
          </Link>
          <p className="text-sm font-medium text-[#52635a]">{car.location_city}</p>
        </div>

        <section aria-label="Vehicle photos" className={extraImages.length > 0 ? 'mt-6 grid gap-4 lg:grid-cols-[2fr_1fr]' : 'mt-6'}>
          <div className={`relative overflow-hidden rounded-2xl bg-[#e8eeea] ${extraImages.length > 0
            ? 'aspect-[16/10] lg:aspect-auto lg:min-h-[480px]'
            : 'aspect-[16/10] sm:aspect-[16/7] lg:max-h-[580px]'}`}>
            <Image
              src={heroImage}
              alt={imageUrls.length > 0 ? `Photo of ${car.make} ${car.model}` : 'Representative vehicle image'}
              fill
              className="object-cover"
              priority
              sizes={extraImages.length > 0 ? '(max-width: 1024px) 100vw, 66vw' : '100vw'}
            />
            {imageUrls.length === 0 ? (
              <span className="absolute bottom-4 left-4 rounded-lg bg-white px-3 py-2 text-xs font-semibold text-[#173d2e] shadow-sm">
                Representative image
              </span>
            ) : null}
          </div>
          {extraImages.length > 0 ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
              {extraImages.map((src, index) => (
                <div key={src} className="relative aspect-[16/10] overflow-hidden rounded-2xl bg-[#e8eeea] lg:aspect-auto lg:min-h-[230px]">
                  <Image
                    src={src}
                    alt={`Additional photo ${index + 2} of ${car.make} ${car.model}`}
                    fill
                    className="object-cover"
                    sizes="(max-width: 1024px) 50vw, 33vw"
                  />
                </div>
              ))}
            </div>
          ) : null}
        </section>

        <section className="mt-9 grid gap-8 lg:grid-cols-[1fr_420px] xl:gap-12">
          <div>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700">{getCarTypeLabel(car.car_type)}</p>
                <h1 className="font-display mt-2 text-4xl font-medium tracking-[-0.04em] text-slate-950 sm:text-5xl">
                  {car.make} {car.model} <span className="text-slate-400">{car.year}</span>
                </h1>
                <div className="mt-4 flex flex-wrap items-center gap-3 text-sm text-slate-600">
                  <span className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1.5 ring-1 ring-slate-200">
                    <LocationIcon className="h-4 w-4 text-emerald-700" />
                    {car.location_city}{car.location_detail ? ` · ${car.location_detail}` : ''}
                  </span>
                  {nextAvailableDate ? (
                    <span className="rounded-full bg-emerald-50 px-3 py-1.5 font-medium text-emerald-800 ring-1 ring-emerald-100">
                      Available from {formatFriendlyDate(nextAvailableDate)}
                    </span>
                  ) : null}
                </div>
              </div>
            </div>

            <section aria-labelledby="vehicle-overview-heading" className="mt-9 border-t border-[#dfe6e2] pt-8">
              <h2 id="vehicle-overview-heading" className="font-display text-2xl font-medium tracking-[-0.02em] text-slate-950">
                Vehicle overview
              </h2>
              <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-5 border-y border-[#e5ebe6] py-5 sm:grid-cols-3">
                <div>
                  <dt className="text-xs font-medium text-[#52635a]">Model year</dt>
                  <dd className="mt-1 text-sm font-semibold text-[#173d2e]">{car.year}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-[#52635a]">Vehicle type</dt>
                  <dd className="mt-1 text-sm font-semibold text-[#173d2e]">{getCarTypeLabel(car.car_type)}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-[#52635a]">Collection city</dt>
                  <dd className="mt-1 text-sm font-semibold text-[#173d2e]">{car.location_city}</dd>
                </div>
                {car.location_detail ? (
                  <div className="col-span-2 sm:col-span-3">
                    <dt className="text-xs font-medium text-[#52635a]">Collection area</dt>
                    <dd className="mt-1 text-sm font-semibold text-[#173d2e]">{car.location_detail}</dd>
                  </div>
                ) : null}
              </dl>
              {car.description ? (
                <p className="mt-6 max-w-3xl whitespace-pre-line text-[15px] leading-7 text-[#52635a]">
                  {car.description}
                </p>
              ) : null}
              <div className="mt-8 space-y-2">
                <h3 className="text-base font-semibold text-slate-900">Questions before you book?</h3>
                <p className="max-w-2xl text-sm leading-6 text-[#52635a]">
                  For insurance, mileage, cancellation terms or collection arrangements, contact our team before paying.
                </p>
                <Link href="/support" className="inline-flex min-h-11 items-center text-sm font-semibold text-emerald-800 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700">
                  Ask about this rental
                </Link>
              </div>
            </section>

            <div className="mt-10 border-t border-slate-200/80 pt-8">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-700">Past renters</p>
                  <h2 className="font-display mt-2 text-2xl font-medium text-slate-950">Reviews</h2>
                </div>
              </div>
              <CarReviews reviews={reviews ?? []} />
            </div>
          </div>

          <aside>
            <div className="sticky top-6 rounded-3xl border border-slate-200/70 bg-white p-6 shadow-[0_24px_60px_-38px_rgba(15,23,42,0.45)] sm:p-7">
              <div className="flex items-end justify-between gap-4 border-b border-slate-100 pb-5">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">Daily rate</p>
                  <p className="font-display mt-1 text-4xl font-medium tracking-[-0.035em] text-emerald-950">
                    {formatDailyRateUsd(Number(car.daily_rate_usd))}
                    <span className="ml-1 text-sm font-medium text-slate-400">/ day</span>
                  </p>
                </div>
              </div>
              <BookingForm
                key={`${car.id}-${requestedStart ?? ''}-${requestedEnd ?? ''}`}
                carId={car.id}
                dailyRate={Number(car.daily_rate_usd)}
                refundableDepositUsd={Number(car.refundable_deposit_usd ?? 0)}
                availability={availability ?? []}
                nextAvailableDate={nextAvailableDate}
                horizonEnd={horizonEnd}
                isLoggedIn={Boolean(user)}
                initialStartDate={requestedStart}
                initialEndDate={requestedEnd}
              />
              <p className="mt-5 text-center text-xs leading-5 text-[#52635a]">Review your dates and total before continuing to PayPal.</p>
            </div>
          </aside>
        </section>
      </div>
    </div>
  );
}

function LocationIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Zm-7 2.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z" />
    </svg>
  );
}

function formatFriendlyDate(iso: string) {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}