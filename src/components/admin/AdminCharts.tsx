'use client'

import { useState } from 'react'
import { TrendingUp, BarChart3, Users, Eye, ArrowUpRight } from 'lucide-react'
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar } from 'recharts'

export interface DailyViews { day: string; views: number; visitors: number }
export interface SportTotals { name: string; articles: number; views: number }

const RANGES = [7, 14, 30] as const
const AXIS = { tick: { fill: '#94a3b8', fontSize: 11 }, axisLine: false, tickLine: false }
const TOOLTIP = { backgroundColor: '#0f172a', border: '1px solid #334155', borderRadius: 12, color: '#fff', fontSize: 12 }

function dayLabel(day: string) {
    return new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
}

function Stat({ icon: Icon, label, value }: { icon: typeof Eye; label: string; value: number }) {
    return (
        <div className="bg-muted/40 border border-border rounded-xl p-3">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Icon className="w-3.5 h-3.5" /> {label}
            </div>
            <p className="text-xl font-bold mt-1">{value.toLocaleString()}</p>
        </div>
    )
}

/** All numbers come from the database: analytics_events for traffic, news for sports. */
export function AdminCharts({ daily, sports }: { daily: DailyViews[]; sports: SportTotals[] }) {
    const [range, setRange] = useState<(typeof RANGES)[number]>(7)
    const data = daily.slice(-range).map(row => ({ ...row, name: dayLabel(row.day) }))
    const views = data.reduce((sum, row) => sum + row.views, 0)
    const busiest = data.reduce((max, row) => Math.max(max, row.visitors), 0)

    return (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 bg-card border border-border rounded-2xl p-6 shadow-sm">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                    <div>
                        <h3 className="flex items-center gap-2 font-display font-bold text-lg">
                            <TrendingUp className="w-4 h-4 text-red-600" /> Article Views
                        </h3>
                        <p className="text-xs text-muted-foreground mt-1">
                            Recorded views of articles per day (IST). Bots can be included, so use Google Analytics for visitors.
                        </p>
                    </div>
                    <div className="flex items-center gap-1 p-1 bg-muted/60 rounded-xl border border-border text-xs font-semibold self-start">
                        {RANGES.map(days => (
                            <button
                                key={days}
                                type="button"
                                aria-pressed={range === days}
                                onClick={() => setRange(days)}
                                className={`px-2.5 py-1.5 rounded-lg ${range === days ? 'bg-card shadow-sm font-bold' : 'text-muted-foreground'}`}
                            >
                                {days}D
                            </button>
                        ))}
                    </div>
                </div>
                <div className="grid grid-cols-3 gap-3 mb-6">
                    <Stat icon={Eye} label="Article views" value={views} />
                    <Stat icon={ArrowUpRight} label="Average per day" value={Math.round(views / range)} />
                    <Stat icon={Users} label="Most visitors in a day" value={busiest} />
                </div>
                <div className="w-full h-64 sm:h-72">
                    <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={data} margin={{ top: 5, right: 10, left: -10, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.15)" vertical={false} />
                            <XAxis dataKey="name" {...AXIS} />
                            <YAxis allowDecimals={false} {...AXIS} />
                            <Tooltip contentStyle={TOOLTIP} />
                            <Area type="monotone" dataKey="views" name="Views" stroke="#dc2626" strokeWidth={2.5} fill="#dc2626" fillOpacity={0.12} />
                            <Area type="monotone" dataKey="visitors" name="Visitors" stroke="#3b82f6" strokeWidth={2} fill="#3b82f6" fillOpacity={0.12} />
                        </AreaChart>
                    </ResponsiveContainer>
                </div>
            </div>

            <div className="lg:col-span-4 bg-card border border-border rounded-2xl p-6 shadow-sm">
                <h3 className="flex items-center gap-2 font-display font-bold text-lg">
                    <BarChart3 className="w-4 h-4 text-blue-600" /> Top Sports
                </h3>
                <p className="text-xs text-muted-foreground mt-1 mb-6">Published articles by category</p>
                <div className="w-full h-64 sm:h-72">
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={sports} layout="vertical" margin={{ top: 5, right: 15, left: 10, bottom: 5 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.15)" horizontal={false} />
                            <XAxis type="number" allowDecimals={false} {...AXIS} />
                            <YAxis dataKey="name" type="category" width={85} {...AXIS} />
                            <Tooltip contentStyle={TOOLTIP} />
                            <Bar dataKey="articles" name="Articles" fill="#ef4444" radius={[0, 6, 6, 0]} />
                        </BarChart>
                    </ResponsiveContainer>
                </div>
            </div>
        </div>
    )
}
