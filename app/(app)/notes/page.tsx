import { requirePageUser } from "@/lib/session";
import { listNotes } from "@/lib/queries";
import { NotesView } from "./notes-view";

export const dynamic = "force-dynamic";
export const metadata = { title: "Notes" };

export default async function NotesPage({ searchParams }: { searchParams: Promise<{ id?: string; new?: string }> }) {
  const user = await requirePageUser();
  const sp = await searchParams;
  const notes = await listNotes(user);
  return <NotesView notes={notes} initialId={sp.id} createNew={sp.new === "1"} />;
}
