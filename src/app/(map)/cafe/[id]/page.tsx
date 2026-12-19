import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { ANSWERS, QUESTIONS, answerLabel, findCafe, type Cafe } from "@/lib/cafes";
import { siteUrl } from "@/lib/site";

type Props = { params: Promise<{ id: string }> };

function describe(cafe: Cafe) {
  const facts = QUESTIONS.flatMap((question) =>
    cafe[question] ? [`${ANSWERS[question].label}: ${answerLabel(question, cafe[question]).toLowerCase()}`] : [],
  );
  return [`Working from ${cafe.name} in ${cafe.hood}, San Francisco.`, ...facts.map((fact) => `${fact}.`)].join(" ");
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const cafe = findCafe((await params).id);
  if (!cafe) return { robots: { index: false } };
  const title = `${cafe.name}, ${cafe.hood}`;
  return {
    title,
    description: describe(cafe),
    alternates: { canonical: `/cafe/${cafe.id}` },
    openGraph: { title, description: describe(cafe), url: `/cafe/${cafe.id}`, images: "/opengraph-image" },
  };
}

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const clock = (minute: number) => `${String(Math.floor((minute % 1440) / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;

export default async function CafePage({ params }: Props) {
  const { id } = await params;
  const cafe = findCafe(id);
  // Cafés that visitors added live in the database and load with the map.
  if (!cafe && !id.startsWith("added-")) redirect("/");
  if (!cafe) return null;

  const data = {
    "@context": "https://schema.org",
    "@type": "CafeOrCoffeeShop",
    name: cafe.name,
    url: `${siteUrl}/cafe/${cafe.id}`,
    sameAs: cafe.site,
    telephone: cafe.phone && `+1${cafe.phone}`,
    address: { "@type": "PostalAddress", streetAddress: cafe.address || undefined, addressLocality: "San Francisco", addressRegion: "CA", addressCountry: "US" },
    geo: { "@type": "GeoCoordinates", latitude: cafe.lat, longitude: cafe.lng },
    openingHoursSpecification: cafe.week?.flatMap((spans, day) =>
      spans.map(([opens, closes]) => ({ "@type": "OpeningHoursSpecification", dayOfWeek: DAYS[day], opens: clock(opens), closes: clock(closes) })),
    ),
  };
  return <script dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} type="application/ld+json" />;
}
