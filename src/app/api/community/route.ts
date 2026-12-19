import { readCommunity, respond } from "@/server/community";

export const dynamic = "force-dynamic";

export const GET = () => respond(readCommunity);
