import { redirect } from "next/navigation";

export default async function EditorPage(props: { searchParams: Promise<{ s?: string }> }) {
  const searchParams = await props.searchParams;
  const s = searchParams.s;
  redirect(s ? `/?s=${s}` : "/");
}
