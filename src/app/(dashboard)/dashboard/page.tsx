import Image from 'next/image';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { formatDailyRateUsd } from '@/lib/money';
import { carListingImageUrl } from '@/lib/carImages';

function statusBadge(status: string) {
  const map: Record<string, string> = {
    pending: 'bg-amber-50 text-amber-800 ring-amber-200',
    confirmed: 'bg-sky-50 text-sky-800 ring-sky-200',
    completed: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
    cancelled: 'bg-slate-100 text-slate-600 ring-slate-200',
  };
  return map[status] ?? 'bg-slate-100 text-slate-700 ring-slate-200';
}

export default async function DashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const [{ data: profile }, { data: bookings }, { data: recommendedCars }] = await Promise.all([
    supabase.from('profiles').select('display_name').eq('id', user.id).maybeSingle(),
    supabase
      .from('bookings')
      .select(
        `
        id, start_date, end_date, status, total_amount_usd, car_id,
        cars (id, make, model, year, image_urls, daily_rate_usd, location_city, car_type)
      `,
      )
      .eq('renter_id', user.id)
      .order('created_at', { ascending: false }),
    supabase
      .from('cars')
      .select('id, make, model, year, car_type, location_city, daily_rate_usd, image_urls, description')
      .eq('is_active', true)
      .order('created_at', { ascending: false })
      .limit(3),
  ]);

  const rows = bookings ?? [];
  const today = new Date().toISOString().slice(0, 10);
  const upcoming = rows
    .filter((booking) => ['pending', 'confirmed'].includes(booking.status) && booking.end_date >= today)
    .sort((a, b) => a.start_date.localeCompare(b.start_date));
  const completed = rows.filter((booking) => booking.status === 'completed');
  const firstName = profile?.display_name?.trim().split(/\s+/)[0];
  const nextTrip = upcoming[0];
  const nextCarRaw = nextTrip?.cars;
  const nextCar = (Array.isArray(nextCarRaw) ? nextCarRaw[0] : nextCarRaw) as {
    make?: string;
    model?: string;
    year?: number;
    image_urls?: string[] | null;
    location_city?: string;
    car_type?: string;
  } | null | undefined;
  const nextCarImage = nextCar
    ? carListingImageUrl({ image_urls: nextCar.image_urls, car_type: nextCar.car_type ?? 'other' })
    : null;
  const hasActualNextCarPhoto = Boolean(nextCar?.image_urls?.some((url) => typeof url === 'string' && url.trim()));

  return (
    <div className="mx-auto max-w-7xl">
      <header className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display mt-2 text-4xl font-medium tracking-[-0.035em] text-slate-950 sm:text-5xl">
            {firstName ? `Welcome back, ${firstName}.` : 'Welcome back.'}
          </h1>
          <p className="mt-3 max-w-2xl text-base leading-7 text-slate-600">
            {nextTrip
              ? 'Your next rental and everything you need for the journey.'
              : 'Find your next car, or revisit your past rentals.'}
          </p>
        </div>
        <Link
          href="/listings"
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-800 px-5 py-3 text-sm font-semibold text-emerald-900 transition hover:bg-emerald-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
        >
          Browse cars <span aria-hidden>→</span>
        </Link>
      </header>

      <section aria-labelledby="next-trip-heading" className="mt-8 overflow-hidden rounded-2xl bg-white shadow-[0_18px_52px_-38px_rgba(15,23,42,0.33)]">
        {nextTrip ? (
          <div className="grid lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)]">
            <div className="relative min-h-[235px] bg-[#e8eeea] sm:min-h-[310px] lg:min-h-[375px]">
              {nextCarImage ? (
                <Image
                  src={nextCarImage}
                  alt={hasActualNextCarPhoto && nextCar?.make && nextCar?.model ? `${nextCar.make} ${nextCar.model}` : 'Representative vehicle image'}
                  fill
                  priority
                  className="object-cover"
                  sizes="(max-width: 1024px) 100vw, 46vw"
                />
              ) : (
                <div className="flex h-full min-h-[235px] items-center justify-center px-6 text-center text-sm text-[#52635a]">
                  Vehicle photo unavailable
                </div>
              )}
              {nextCarImage && !hasActualNextCarPhoto ? (
                <span className="absolute bottom-4 left-4 rounded-lg bg-white px-3 py-2 text-xs font-semibold text-[#173d2e] shadow-sm">
                  Representative image
                </span>
              ) : null}
            </div>
            <div className="flex min-w-0 flex-col justify-between p-6 sm:p-8 lg:p-10">
              <div>
                <div className="flex flex-wrap items-center gap-3">
                  <h2 id="next-trip-heading" className="text-sm font-semibold text-emerald-900">
                    Your next rental
                  </h2>
                  <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold capitalize ring-1 ${statusBadge(nextTrip.status)}`}>
                    {nextTrip.status}
                  </span>
                </div>
                <h3 className="font-display mt-5 text-3xl font-medium tracking-[-0.03em] text-slate-950 sm:text-4xl">
                  {nextCar?.make && nextCar?.model ? `${nextCar.make} ${nextCar.model}` : 'Your rental vehicle'}
                </h3>
                <p className="mt-2 text-sm text-[#52635a]">
                  {nextCar?.year ? `${nextCar.year} · ` : ''}{nextCar?.location_city ?? 'Collection details in your booking'}
                </p>
                <p className="mt-4 text-sm leading-6 text-[#52635a]">
                  {nextTrip.status === 'pending'
                    ? 'Your booking is pending confirmation. Check the trip details for updates.'
                    : 'Your booking is confirmed. Review the dates and collection details before your trip.'}
                </p>
              </div>
              <dl className="mt-7 grid grid-cols-2 gap-5 border-t border-[#e5ebe6] pt-5">
                <div>
                  <dt className="text-xs font-semibold text-[#52635a]">Pick-up</dt>
                  <dd className="mt-1 text-sm font-semibold text-[#173d2e]">{formatDate(nextTrip.start_date)}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold text-[#52635a]">Return</dt>
                  <dd className="mt-1 text-sm font-semibold text-[#173d2e]">{formatDate(nextTrip.end_date)}</dd>
                </div>
              </dl>
              <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
                <p className="text-sm text-[#52635a]">
                  Booking total <span className="font-semibold text-slate-900">{formatDailyRateUsd(Number(nextTrip.total_amount_usd))}</span>
                </p>
                <Link
                  href={`/dashboard/bookings/${nextTrip.id}`}
                  className="rcc-primary-action min-h-[48px] rounded-xl px-5"
                >
                  View booking
                </Link>
              </div>
            </div>
          </div>
        ) : (
          <div className="px-6 py-12 sm:px-10 sm:py-16">
            <h2 id="next-trip-heading" className="font-display text-3xl font-medium tracking-[-0.03em] text-slate-950 sm:text-4xl">
              No upcoming rentals yet
            </h2>
            <p className="mt-3 max-w-lg text-base leading-7 text-[#52635a]">
              Choose a car and your dates to plan your next journey.
            </p>
            <Link href="/listings" className="rcc-primary-action mt-6 rounded-xl px-6">
              Find a car
            </Link>
          </div>
        )}
      </section>

      <div className="mt-6 flex flex-wrap items-center gap-x-8 gap-y-3 border-b border-[#dfe6e2] pb-6 text-sm text-[#52635a]">
        <p>Upcoming <span className="ml-1 font-semibold tabular-nums text-[#173d2e]">{upcoming.length}</span></p>
        <p>Completed <span className="ml-1 font-semibold tabular-nums text-[#173d2e]">{completed.length}</span></p>
        <p>All bookings <span className="ml-1 font-semibold tabular-nums text-[#173d2e]">{rows.length}</span></p>
        <Link href="/dashboard/bookings" className="font-semibold text-emerald-800 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 sm:ml-auto">
          Booking history
        </Link>
      </div>

      {upcoming.length > 1 ? (
        <section aria-labelledby="other-trips-heading" className="mt-9">
          <h2 id="other-trips-heading" className="font-display text-2xl font-medium tracking-[-0.02em] text-slate-950">
            More upcoming trips
          </h2>
          <ul className="mt-4 divide-y divide-[#e5ebe6] overflow-hidden rounded-2xl bg-white px-5 sm:px-7">
            {upcoming.slice(1, 4).map((booking) => (
              <li key={booking.id} className="flex flex-wrap items-center justify-between gap-4 py-5">
                <div>
                  <p className="text-sm font-semibold text-[#173d2e]">
                    {formatDate(booking.start_date)} – {formatDate(booking.end_date)}
                  </p>
                  <p className="mt-1 text-xs capitalize text-[#52635a]">Status: {booking.status}</p>
                </div>
                <Link href={`/dashboard/bookings/${booking.id}`} className="text-sm font-semibold text-emerald-800 hover:underline">
                  View booking
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {(recommendedCars ?? []).length > 0 ? (
      <section className="mt-10">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-3xl font-medium tracking-[-0.025em] text-slate-950">Explore more cars</h2>
          </div>
          <Link href="/listings" className="hidden text-sm font-semibold text-emerald-800 hover:text-emerald-950 sm:block">
            View all cars →
          </Link>
        </div>

        <div className="mt-6 grid gap-5 md:grid-cols-3">
          {(recommendedCars ?? []).map((car) => (
            <Link
              key={car.id}
              href={`/listings/${car.id}`}
              className="group overflow-hidden rounded-3xl border border-slate-200/70 bg-white shadow-[0_18px_45px_-38px_rgba(15,23,42,0.5)] transition hover:-translate-y-0.5 hover:shadow-[0_22px_50px_-35px_rgba(15,23,42,0.5)]"
            >
              <div className="relative aspect-[16/10] overflow-hidden bg-slate-100">
                <Image
                  src={carListingImageUrl(car)}
                  alt={`${car.make} ${car.model}`}
                  fill
                  className="object-cover transition duration-500 group-hover:scale-[1.03]"
                  sizes="(max-width: 768px) 100vw, 33vw"
                />
              </div>
              <div className="p-5">
                <p className="font-semibold text-slate-950">{car.make} {car.model} ({car.year})</p>
                <div className="mt-2 flex items-center justify-between gap-3">
                  <span className="text-sm text-slate-500">{car.location_city}</span>
                  <span className="font-semibold text-emerald-900">{formatDailyRateUsd(Number(car.daily_rate_usd))}<span className="text-xs font-medium text-slate-400"> / day</span></span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </section>
      ) : null}
    </div>
  );
}

function formatDate(date: string) {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}
