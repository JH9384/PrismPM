import { createRoot } from "react-dom/client"
import { Button } from "@/ui/button"
import { Badge } from "@/ui/badge"
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/ui/card"
import { Input } from "@/ui/input"
import { Label } from "@/ui/label"
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/ui/select"
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/ui/table"

const rows = [["Nov 21", "Rent", "Home", "€1,100"], ["Nov 20", "Market", "Food", "€64"], ["Nov 18", "Train", "Travel", "€240"], ["Nov 15", "Cinema", "Fun", "€32"], ["Nov 12", "Groceries", "Food", "€118"]]
const bars = [["Food", 820], ["Home", 1100], ["Travel", 240], ["Fun", 155]]

function Chart() {
  const max = Math.max(...bars.map((b) => b[1])), w = 320, h = 180, pad = 22, step = w / bars.length, bw = step * 0.56
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto" role="img" aria-label="Spending by category">
      {bars.map(([k, v], i) => {
        const bh = ((h - pad * 2) * v) / max, x = i * step + (step - bw) / 2
        return (
          <g key={k}>
            <rect x={x} y={h - pad - bh} width={bw} height={bh} rx={4} className={v === max ? "fill-brand" : "fill-foreground/80"} />
            <text x={x + bw / 2} y={h - 6} textAnchor="middle" className="fill-muted-foreground text-xs">{k}</text>
            <text x={x + bw / 2} y={h - pad - bh - 6} textAnchor="middle" className="fill-muted-foreground text-xs">{v}</text>
          </g>
        )
      })}
    </svg>
  )
}

function Stat({ label, value, tone }) {
  return <Card><CardHeader><p className="text-sm text-muted-foreground">{label}</p><p className={`text-2xl font-semibold ${tone ?? ""}`}>{value}</p></CardHeader></Card>
}

function App() {
  return (
    <div className="mx-auto max-w-6xl px-4 pb-10 md:px-8">
      <header className="flex items-center justify-between py-6">
        <div className="flex items-center gap-3"><h1 className="text-xl font-semibold tracking-tight">Budget</h1><Badge variant="secondary">Verified model</Badge></div>
        <Button variant="outline" size="sm">Export</Button>
      </header>
      <main className="grid gap-6">
        <section className="grid gap-4 md:grid-cols-3" aria-label="Totals"><Stat label="Income" value="€4,200" /><Stat label="Spent" value="€2,315" /><Stat label="Left" value="€1,885" tone="text-success" /></section>
        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Add an expense</CardTitle><CardDescription>The model checks every entry against the month&apos;s budget.</CardDescription></CardHeader>
            <CardContent>
              <form className="grid gap-4" noValidate>
                <div className="grid gap-2"><Label htmlFor="what">Description</Label><Input id="what" defaultValue="Groceries" /></div>
                <div className="grid gap-2"><Label htmlFor="amount" className="text-destructive">Amount</Label><Input id="amount" defaultValue="-12" aria-invalid="true" aria-describedby="amount-error" /><p id="amount-error" className="text-sm text-destructive">An expense is more than zero.</p></div>
                <div className="grid gap-2"><Label htmlFor="category">Category</Label>
                  <Select defaultValue="Food"><SelectTrigger id="category" className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>{["Food", "Home", "Travel", "Fun"].map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select></div>
                <Button type="submit">Add expense</Button>
              </form>
            </CardContent>
          </Card>
          <Card><CardHeader><CardTitle>By category</CardTitle><CardDescription>This month</CardDescription></CardHeader><CardContent><Chart /></CardContent></Card>
        </div>
        <Card>
          <CardHeader><CardTitle>Transactions</CardTitle></CardHeader>
          <CardContent>
            <Table>
              <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Description</TableHead><TableHead>Category</TableHead><TableHead className="text-right">Amount</TableHead></TableRow></TableHeader>
              <TableBody>{rows.map((r) => <TableRow key={r[0]}><TableCell>{r[0]}</TableCell><TableCell>{r[1]}</TableCell><TableCell><Badge variant="secondary">{r[2]}</Badge></TableCell><TableCell className="text-right">{r[3]}</TableCell></TableRow>)}</TableBody>
            </Table>
          </CardContent>
        </Card>
      </main>
    </div>
  )
}

createRoot(document.getElementById("root")).render(<App />)
