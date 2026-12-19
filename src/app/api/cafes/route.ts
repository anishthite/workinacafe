import { RequestError, readBody, readText, respond, visitorWithin } from "@/server/community";

export const POST = (request: Request) =>
  respond(async () => {
    const body = await readBody(request);
    const name = readText(body.name, "Name", { max: 80, required: true });
    const address = readText(body.address, "Address", { max: 120, required: true });
    const hood = readText(body.hood, "Neighborhood", { max: 40 }) ?? "San Francisco";
    const site = readText(body.site, "Website", { max: 200 });
    if (site && !/^https?:\/\/[^\s/]+\.[^\s]+$/i.test(site)) throw new RequestError("The website should start with https://");
    const lng = Number(body.lng);
    const lat = Number(body.lat);
    if (!(lng > -122.53 && lng < -122.35 && lat > 37.7 && lat < 37.84)) throw new RequestError("Put the pin inside San Francisco.");

    const { db, visitor } = await visitorWithin(request, "added_cafes");
    const id = `added-${crypto.randomUUID().slice(0, 8)}`;
    await db
      .prepare("INSERT INTO added_cafes (id, name, address, hood, lng, lat, site, visitor, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(id, name, address, hood, lng, lat, site, visitor, Date.now())
      .run();
    return { id };
  });
