import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Sprite Demo",
};

export default function SpriteLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
