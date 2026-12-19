import { CafeExplorer } from "@/components/cafe-explorer";

/** The map stays mounted while the address moves between "/" and "/cafe/…". */
export default function MapLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <CafeExplorer />
      {children}
    </>
  );
}
