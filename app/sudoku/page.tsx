import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Sudoku — Jogaço",
  description: "Jogue Sudoku clássico, mini ou gigante.",
};

export default function SudokuPage() {
  return (
    <div className="game-page">
      <Link className="back" href="/">← Todos os jogos</Link>
      <h1 className="game-title">Sudoku</h1>
      <iframe
        title="Sudoku"
        src="/sudoku/index.html"
        style={{ display: "block", width: "100%", maxWidth: 432, height: 780, margin: "0 auto", border: 0 }}
      />
    </div>
  );
}
