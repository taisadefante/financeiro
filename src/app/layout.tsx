import type { Metadata } from "next";
import "bootstrap/dist/css/bootstrap.min.css";
import { AuthProvider } from "@/components/AuthProvider";

export const metadata: Metadata = {
  title: "Sistema Financeiro Pessoal IA",
  description:
    "Controle financeiro pessoal com metas e análise inteligente.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR">
      <body
        style={{
          margin: 0,
          background: "#f5f7fb",
          color: "#1f2937",
        }}
      >
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}