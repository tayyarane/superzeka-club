import type { Metadata } from "next";
import { NabizFeed } from "@/components/NabizFeed";

export const metadata: Metadata = {
  title: "Nabız — Yapay Zeka Haberleri",
  description:
    "Modeller, girişimler, Türkiye ekosistemi ve donanım dünyasından Sade Anlatım ve Derin Teknik modlu global yapay zeka haberleri.",
};

export default function NabizPage() {
  return <NabizFeed />;
}
