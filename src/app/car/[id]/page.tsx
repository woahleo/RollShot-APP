import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getMe } from "@/lib/supabase/server";
import { blockedIds } from "@/lib/blocks";
import ReportBlock from "@/components/ReportBlock";
import { carLabel, photoUrl, type Car } from "@/lib/types";
import ShotCard, { type ShotRow } from "@/components/ShotCard";
import PhotoGallery from "@/components/PhotoGallery";

async function load(id: string) {
  const { supabase, user } = await getMe();
  const { data } = await supabase.from("cars").select("*, public").eq("id", id).maybeSingle();
  const car = data as (Car & { public: boolean }) | null;
  if (!car) return { supabase, user, car: null, shots: [] as ShotRow[] };
  const { data: rows } = await supabase
    .from("shoot_posts")
    .select("*, pro:pros(profiles(name))")
    .eq("car_id", id)
    .eq("hidden_by_owner", false)
    .order("shoot_date", { ascending: false });
  return { supabase, user, car, shots: (rows ?? []) as unknown as ShotRow[] };
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const { car } = await load(id);
  return car ? { title: `${carLabel(car)} · Rollshot` } : { title: "Car" };
}

export default async function CarPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user, car, shots } = await load(id);
  if (!car) notFound();
  const mine = user?.id === car.owner_id;
  if (!car.public && !mine) notFound();
  const blocked = user && !mine ? (await blockedIds(supabase, user.id)).has(car.owner_id) : false;

  return (
    <main className="wrap">
      <p className="eyebrow">{shots.length} shoot{shots.length === 1 ? "" : "s"} on Rollshot</p>
      <h1>{carLabel(car)}</h1>
      {car.mods && <p className="lede">{car.mods}</p>}
      {mine && !car.public && <p className="notice">This page is off. Turn it on in your <Link href="/me">garage</Link> to share it.</p>}

      {(car.photos?.length ?? 0) > 0 && (
        <>
          <p className="eyebrow owner-sub">From the owner</p>
          <PhotoGallery photos={car.photos!.map(photoUrl)} alt={carLabel(car)} />
        </>
      )}
      {shots.length > 0 && (car.photos?.length ?? 0) > 0 && <p className="eyebrow owner-sub">Shot by creators on Rollshot</p>}
      {shots.length === 0 ? (
        <p className="notice" style={{ marginTop: 20 }}>
          No shoots yet.{" "}
          {mine ? <>Once a creator posts the photos from a shoot, they show up here. <Link href="/book">Book one</Link>.</> : "Check back after its next shoot."}
        </p>
      ) : (
        <div className="grid pros" style={{ marginTop: 20 }}>
          {shots.map((s) => <ShotCard key={s.id} s={s} />)}
        </div>
      )}
      {mine && <p className="small muted" style={{ marginTop: 28 }}>Anyone with this link can see this page. Your name isn&apos;t on it.</p>}
      {user && !mine && (
        <div className="flag-row"><ReportBlock kind="user" targetId={car.owner_id} userId={car.owner_id} name="" label="this owner" blocked={blocked} /></div>
      )}
    </main>
  );
}
