import CasesDashboard from "./_CasesDashboard";

export function Dashboard() {
  return <div className="min-h-screen bg-background text-foreground">
    <div className="border-b border-amber-300 bg-amber-50 px-4 py-2 text-center text-xs font-semibold tracking-wide text-amber-950">
      Dados ilustrativos — prévia visual
    </div>
    <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
      <CasesDashboard />
    </main>
  </div>;
}

export default Dashboard;