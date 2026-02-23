'use client'

import React, { useState, useEffect } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { getScheduleLogs, pauseSchedule, resumeSchedule, cronToHuman, useScheduler } from '@/lib/scheduler'
import type { Schedule, ExecutionLog } from '@/lib/scheduler'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { Skeleton } from '@/components/ui/skeleton'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet'
import { HiOutlineMail, HiOutlineClock, HiOutlineRefresh, HiOutlinePause, HiOutlinePlay, HiOutlineCog, HiOutlineExternalLink, HiOutlineChevronDown, HiOutlineChevronUp, HiOutlineNewspaper, HiOutlineCheck, HiOutlineX, HiOutlineInbox } from 'react-icons/hi'

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const COORDINATOR_AGENT_ID = '699c6884f75ee4297f34b8ba'
const RESEARCH_AGENT_ID = '699c6862dbe0724fa0536af6'
const EMAIL_AGENT_ID = '699c687363be0d4b5eeeb661'
const SCHEDULE_ID = '699c6889399dfadeac38a546'
const CRON_EXPRESSION = '*/10 * * * *'

const THEME_VARS = {
  '--background': '0 0% 4%',
  '--foreground': '0 0% 95%',
  '--card': '0 0% 6%',
  '--card-foreground': '0 0% 95%',
  '--primary': '0 0% 95%',
  '--primary-foreground': '0 0% 9%',
  '--secondary': '0 0% 12%',
  '--secondary-foreground': '0 0% 95%',
  '--accent': '0 0% 18%',
  '--accent-foreground': '0 0% 95%',
  '--muted': '0 0% 15%',
  '--muted-foreground': '0 0% 60%',
  '--border': '0 0% 15%',
  '--input': '0 0% 20%',
  '--destructive': '0 63% 31%',
  '--destructive-foreground': '0 0% 95%',
  '--ring': '0 0% 95%',
  '--radius': '0.125rem',
} as React.CSSProperties

const STORAGE_KEY_EMAIL = 'anp_recipient_email'
const STORAGE_KEY_DIGESTS = 'anp_digests'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface Headline {
  title?: string
  summary?: string
  source?: string
  url?: string
}

interface DigestEntry {
  id: string
  timestamp: string
  subject: string
  recipient: string
  email_sent: boolean
  headlines_count: number
  headlines: Headline[]
  status: string
}

// ---------------------------------------------------------------------------
// Sample Data
// ---------------------------------------------------------------------------

const SAMPLE_DIGESTS: DigestEntry[] = [
  {
    id: 'sample-001',
    timestamp: '2026-02-23T10:00:00Z',
    subject: 'AI News Pulse - 2026-02-23 10:00 UTC',
    recipient: 'user@example.com',
    email_sent: true,
    headlines_count: 4,
    headlines: [
      { title: 'OpenAI Launches GPT-5 with Multimodal Reasoning', summary: 'OpenAI has released GPT-5 with advanced multimodal reasoning capabilities and improved context handling up to 1M tokens.', source: 'The Verge', url: 'https://theverge.com/openai-gpt5-launch' },
      { title: 'Google DeepMind Unveils Gemini 3.0', summary: 'DeepMind announces Gemini 3.0 with native code execution, real-time web browsing, and enhanced scientific reasoning.', source: 'TechCrunch', url: 'https://techcrunch.com/deepmind-gemini-3' },
      { title: 'Anthropic Releases Claude Opus 4', summary: 'Anthropic ships Claude Opus 4 with improved instruction following, tool use, and extended thinking capabilities.', source: 'Ars Technica', url: 'https://arstechnica.com/anthropic-claude-opus-4' },
      { title: 'Meta Open-Sources Llama 5 70B', summary: 'Meta releases Llama 5 70B under a permissive license, challenging proprietary model performance benchmarks.', source: 'Wired', url: 'https://wired.com/meta-llama-5' },
    ],
    status: 'success',
  },
  {
    id: 'sample-002',
    timestamp: '2026-02-23T09:50:00Z',
    subject: 'AI News Pulse - 2026-02-23 09:50 UTC',
    recipient: 'user@example.com',
    email_sent: true,
    headlines_count: 3,
    headlines: [
      { title: 'NVIDIA Announces Blackwell Ultra GPUs for AI Training', summary: 'NVIDIA reveals its next-gen Blackwell Ultra architecture, promising 3x performance gains for large-scale AI training workloads.', source: 'The Verge', url: 'https://theverge.com/nvidia-blackwell-ultra' },
      { title: 'EU AI Act Enforcement Begins Today', summary: 'The European Union officially begins enforcing the AI Act, requiring transparency disclosures for high-risk AI systems.', source: 'Reuters', url: 'https://reuters.com/eu-ai-act-enforcement' },
      { title: 'Stability AI Launches Video Generation Model', summary: 'Stability AI debuts Stable Video 3.0 with cinematic quality output and improved temporal coherence.', source: 'VentureBeat', url: 'https://venturebeat.com/stability-video-3' },
    ],
    status: 'success',
  },
  {
    id: 'sample-003',
    timestamp: '2026-02-23T09:40:00Z',
    subject: 'AI News Pulse - 2026-02-23 09:40 UTC',
    recipient: 'user@example.com',
    email_sent: false,
    headlines_count: 2,
    headlines: [
      { title: 'Microsoft Copilot Gets Agent Mode', summary: 'Microsoft adds autonomous agent capabilities to Copilot, enabling multi-step task completion across Office 365 apps.', source: 'ZDNet', url: 'https://zdnet.com/microsoft-copilot-agents' },
      { title: 'Apple Previews On-Device AI Framework', summary: 'Apple reveals a new on-device AI framework for iOS 20, enabling private LLM inference without cloud connectivity.', source: 'MacRumors', url: 'https://macrumors.com/apple-on-device-ai' },
    ],
    status: 'failed',
  },
]

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatTimestamp(ts: string | undefined): string {
  if (!ts) return 'Unknown'
  try {
    const d = new Date(ts)
    if (isNaN(d.getTime())) return ts
    return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
  } catch {
    return ts
  }
}

function formatRelativeTime(ts: string | null | undefined): string {
  if (!ts) return 'Never'
  try {
    const d = new Date(ts)
    if (isNaN(d.getTime())) return ts
    const now = Date.now()
    const diff = now - d.getTime()
    if (diff < 60000) return 'Just now'
    if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`
    if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`
    return `${Math.floor(diff / 86400000)}d ago`
  } catch {
    return ts ?? 'Never'
  }
}

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-2">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### ')) return <h4 key={i} className="font-semibold text-sm mt-3 mb-1">{line.slice(4)}</h4>
        if (line.startsWith('## ')) return <h3 key={i} className="font-semibold text-base mt-3 mb-1">{line.slice(3)}</h3>
        if (line.startsWith('# ')) return <h2 key={i} className="font-bold text-lg mt-4 mb-2">{line.slice(2)}</h2>
        if (line.startsWith('- ') || line.startsWith('* ')) return <li key={i} className="ml-4 list-disc text-sm">{formatInline(line.slice(2))}</li>
        if (/^\d+\.\s/.test(line)) return <li key={i} className="ml-4 list-decimal text-sm">{formatInline(line.replace(/^\d+\.\s/, ''))}</li>
        if (!line.trim()) return <div key={i} className="h-1" />
        return <p key={i} className="text-sm">{formatInline(line)}</p>
      })}
    </div>
  )
}

function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? <strong key={i} className="font-semibold">{part}</strong> : part
  )
}

// ---------------------------------------------------------------------------
// ErrorBoundary
// ---------------------------------------------------------------------------

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-semibold mb-2">Something went wrong</h2>
            <p className="text-muted-foreground mb-4 text-sm">{this.state.error}</p>
            <button onClick={() => this.setState({ hasError: false, error: '' })} className="px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm">
              Try again
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function DigestCard({ digest, expanded, onToggle, onRetry, retrying }: { digest: DigestEntry; expanded: boolean; onToggle: () => void; onRetry?: () => void; retrying?: boolean }) {
  const headlines = Array.isArray(digest?.headlines) ? digest.headlines : []
  const sent = digest?.email_sent === true

  return (
    <Card className="border-[#262626] bg-[#0f0f0f] transition-all duration-200 hover:border-[#333]">
      <button onClick={onToggle} className="w-full text-left">
        <CardHeader className="pb-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1 min-w-0">
              <p className="text-xs text-[#999] tracking-wide mb-1">{formatTimestamp(digest?.timestamp)}</p>
              <CardTitle className="text-sm font-medium text-[#f2f2f2] leading-snug truncate">{digest?.subject ?? 'Untitled Digest'}</CardTitle>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {sent ? (
                <Badge className="bg-emerald-900/40 text-emerald-400 border-emerald-800/50 text-[10px] px-1.5 py-0 font-medium rounded-sm">
                  <HiOutlineCheck className="w-3 h-3 mr-0.5" /> Sent
                </Badge>
              ) : (
                <Badge className="bg-red-900/40 text-red-400 border-red-800/50 text-[10px] px-1.5 py-0 font-medium rounded-sm">
                  <HiOutlineX className="w-3 h-3 mr-0.5" /> Failed
                </Badge>
              )}
              {expanded ? <HiOutlineChevronUp className="w-4 h-4 text-[#999]" /> : <HiOutlineChevronDown className="w-4 h-4 text-[#999]" />}
            </div>
          </div>
          <div className="flex items-center gap-3 mt-1">
            <span className="text-xs text-[#999]">{digest?.headlines_count ?? 0} headlines</span>
            <span className="text-xs text-[#666]">{digest?.recipient ?? ''}</span>
          </div>
        </CardHeader>
      </button>
      {expanded && (
        <CardContent className="pt-0 pb-4">
          <Separator className="bg-[#262626] mb-3" />
          {headlines.length === 0 ? (
            <p className="text-xs text-[#999]">No headlines available.</p>
          ) : (
            <div className="space-y-3">
              {headlines.map((h, idx) => (
                <div key={idx} className="pl-3 border-l-2 border-[#333]">
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="text-sm font-medium text-[#f2f2f2] leading-snug">{h?.title ?? 'Untitled'}</h4>
                    {h?.url && (
                      <a href={h.url} target="_blank" rel="noopener noreferrer" className="shrink-0 text-[#999] hover:text-[#f2f2f2] transition-colors">
                        <HiOutlineExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                  {h?.summary && <p className="text-xs text-[#999] mt-1 leading-relaxed">{h.summary}</p>}
                  {h?.source && <span className="text-[10px] text-[#666] mt-1 inline-block tracking-wide uppercase">{h.source}</span>}
                </div>
              ))}
            </div>
          )}
          {digest?.status && (
            <div className="mt-3 pt-2 border-t border-[#1f1f1f] flex items-center justify-between">
              <span className="text-[10px] text-[#666] tracking-wide uppercase">Status: {digest.status}</span>
              {!sent && onRetry && (
                <Button variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); onRetry() }} disabled={retrying} className="text-xs text-red-400 hover:text-red-300 hover:bg-red-900/20 h-7 px-2 rounded-sm">
                  <HiOutlineRefresh className={`w-3 h-3 mr-1 ${retrying ? 'animate-spin' : ''}`} /> Retry
                </Button>
              )}
            </div>
          )}
        </CardContent>
      )}
    </Card>
  )
}

function SkeletonCard() {
  return (
    <Card className="border-[#262626] bg-[#0f0f0f]">
      <CardHeader className="pb-3">
        <Skeleton className="h-3 w-24 bg-[#1f1f1f] rounded-sm" />
        <Skeleton className="h-4 w-full bg-[#1f1f1f] rounded-sm mt-2" />
        <div className="flex gap-3 mt-2">
          <Skeleton className="h-3 w-16 bg-[#1f1f1f] rounded-sm" />
          <Skeleton className="h-3 w-28 bg-[#1f1f1f] rounded-sm" />
        </div>
      </CardHeader>
    </Card>
  )
}

function AgentStatusRow({ name, purpose, isActive }: { name: string; purpose: string; isActive: boolean }) {
  return (
    <div className="flex items-center justify-between py-2">
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium text-[#f2f2f2] truncate">{name}</p>
        <p className="text-[10px] text-[#666] truncate">{purpose}</p>
      </div>
      <div className={`w-1.5 h-1.5 rounded-full shrink-0 ml-2 ${isActive ? 'bg-emerald-400 animate-pulse' : 'bg-[#333]'}`} />
    </div>
  )
}

// ---------------------------------------------------------------------------
// Main Page
// ---------------------------------------------------------------------------

export default function Page() {
  // Settings state
  const [recipientEmail, setRecipientEmail] = useState('')
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settingsEmail, setSettingsEmail] = useState('')
  const [settingsSaved, setSettingsSaved] = useState(false)

  // Sample data toggle
  const [showSampleData, setShowSampleData] = useState(false)

  // Digest state
  const [digests, setDigests] = useState<DigestEntry[]>([])
  const [expandedId, setExpandedId] = useState<string | null>(null)

  // Agent call state
  const [sending, setSending] = useState(false)
  const [sendStatus, setSendStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null)
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)

  // Schedule state
  const { schedules, loading: schedulerLoading, error: schedulerError, fetchSchedules } = useScheduler()
  const [scheduleData, setScheduleData] = useState<Schedule | null>(null)
  const [executionLogs, setExecutionLogs] = useState<ExecutionLog[]>([])
  const [logsLoading, setLogsLoading] = useState(false)
  const [scheduleToggling, setScheduleToggling] = useState(false)

  // Mounted ref for localStorage
  const [mounted, setMounted] = useState(false)

  // Load from localStorage on mount
  useEffect(() => {
    setMounted(true)
    try {
      const storedEmail = localStorage.getItem(STORAGE_KEY_EMAIL)
      if (storedEmail) {
        setRecipientEmail(storedEmail)
        setSettingsEmail(storedEmail)
      }
      const storedDigests = localStorage.getItem(STORAGE_KEY_DIGESTS)
      if (storedDigests) {
        const parsed = JSON.parse(storedDigests)
        if (Array.isArray(parsed)) setDigests(parsed)
      }
    } catch { /* ignore */ }
  }, [])

  // Persist digests to localStorage
  useEffect(() => {
    if (!mounted) return
    try {
      localStorage.setItem(STORAGE_KEY_DIGESTS, JSON.stringify(digests))
    } catch { /* ignore */ }
  }, [digests, mounted])

  // Load schedule data on mount
  useEffect(() => {
    loadScheduleData()
  }, [])

  const loadScheduleData = async () => {
    const result = await fetchSchedules({ agentId: COORDINATOR_AGENT_ID })
    if (result.success && Array.isArray(result.schedules) && result.schedules.length > 0) {
      const found = result.schedules.find((s: Schedule) => s.id === SCHEDULE_ID) ?? result.schedules[0]
      setScheduleData(found ?? null)
    }
    loadLogs()
  }

  const loadLogs = async () => {
    setLogsLoading(true)
    const logsResult = await getScheduleLogs(SCHEDULE_ID, { limit: 10 })
    if (logsResult.success && Array.isArray(logsResult.executions)) {
      setExecutionLogs(logsResult.executions)
    }
    setLogsLoading(false)
  }

  // Toggle schedule active/paused
  const handleToggleSchedule = async () => {
    if (!scheduleData) return
    setScheduleToggling(true)
    if (scheduleData.is_active) {
      await pauseSchedule(SCHEDULE_ID)
    } else {
      await resumeSchedule(SCHEDULE_ID)
    }
    // Always refresh schedule list after toggle
    const result = await fetchSchedules({ agentId: COORDINATOR_AGENT_ID })
    if (result.success && Array.isArray(result.schedules) && result.schedules.length > 0) {
      const found = result.schedules.find((s: Schedule) => s.id === SCHEDULE_ID) ?? result.schedules[0]
      setScheduleData(found ?? null)
    }
    setScheduleToggling(false)
  }

  // Send Now
  const handleSendNow = async () => {
    const email = recipientEmail || 'default@example.com'
    setSending(true)
    setSendStatus(null)
    setActiveAgentId(COORDINATOR_AGENT_ID)

    try {
      const result = await callAIAgent(
        `Search for the latest AI news and send an email digest to ${email}`,
        COORDINATOR_AGENT_ID
      )
      setActiveAgentId(null)

      if (result.success) {
        const data = result?.response?.result || {}
        const newDigest: DigestEntry = {
          id: data?.digest_id ?? `digest-${Date.now()}`,
          timestamp: data?.timestamp ?? new Date().toISOString(),
          subject: data?.subject ?? 'AI News Digest',
          recipient: data?.recipient ?? email,
          email_sent: data?.email_sent === true,
          headlines_count: typeof data?.headlines_count === 'number' ? data.headlines_count : 0,
          headlines: Array.isArray(data?.headlines) ? data.headlines : [],
          status: data?.status ?? 'unknown',
        }
        setDigests(prev => [newDigest, ...prev])
        setSendStatus({ type: 'success', message: 'Digest sent successfully!' })
      } else {
        setSendStatus({ type: 'error', message: result?.error ?? 'Failed to send digest.' })
      }
    } catch (err) {
      setActiveAgentId(null)
      setSendStatus({ type: 'error', message: err instanceof Error ? err.message : 'Network error' })
    }
    setSending(false)
  }

  // Retry a failed digest
  const handleRetry = async (digestId: string) => {
    const email = recipientEmail || 'default@example.com'
    setSending(true)
    setSendStatus(null)
    setActiveAgentId(COORDINATOR_AGENT_ID)

    try {
      const result = await callAIAgent(
        `Search for the latest AI news and send an email digest to ${email}`,
        COORDINATOR_AGENT_ID
      )
      setActiveAgentId(null)

      if (result.success) {
        const data = result?.response?.result || {}
        const newDigest: DigestEntry = {
          id: data?.digest_id ?? `digest-${Date.now()}`,
          timestamp: data?.timestamp ?? new Date().toISOString(),
          subject: data?.subject ?? 'AI News Digest',
          recipient: data?.recipient ?? email,
          email_sent: data?.email_sent === true,
          headlines_count: typeof data?.headlines_count === 'number' ? data.headlines_count : 0,
          headlines: Array.isArray(data?.headlines) ? data.headlines : [],
          status: data?.status ?? 'unknown',
        }
        setDigests(prev => [newDigest, ...prev.filter(d => d.id !== digestId)])
        setSendStatus({ type: 'success', message: 'Digest resent successfully!' })
      } else {
        setSendStatus({ type: 'error', message: result?.error ?? 'Retry failed.' })
      }
    } catch (err) {
      setActiveAgentId(null)
      setSendStatus({ type: 'error', message: err instanceof Error ? err.message : 'Network error' })
    }
    setSending(false)
  }

  // Save settings
  const handleSaveSettings = () => {
    setRecipientEmail(settingsEmail)
    try {
      localStorage.setItem(STORAGE_KEY_EMAIL, settingsEmail)
    } catch { /* ignore */ }
    setSettingsSaved(true)
    setTimeout(() => setSettingsSaved(false), 2000)
  }

  // Derived
  const isActive = scheduleData?.is_active ?? true
  const displayDigests = showSampleData ? SAMPLE_DIGESTS : digests
  const cronHuman = cronToHuman(CRON_EXPRESSION)

  return (
    <ErrorBoundary>
      <div style={THEME_VARS} className="min-h-screen bg-background text-foreground font-sans">
        {/* ===================== HEADER ===================== */}
        <header className="sticky top-0 z-40 border-b border-border bg-[#0a0a0a]/95 backdrop-blur-sm">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <HiOutlineNewspaper className="w-5 h-5 text-foreground" />
              <h1 className="text-sm font-semibold text-foreground tracking-wide">AI News Pulse</h1>
              <Badge className={`text-[10px] px-1.5 py-0 font-medium rounded-sm border ${isActive ? 'bg-emerald-900/40 text-emerald-400 border-emerald-800/50' : 'bg-amber-900/40 text-amber-400 border-amber-800/50'}`}>
                <span className={`w-1.5 h-1.5 rounded-full mr-1 inline-block ${isActive ? 'bg-emerald-400' : 'bg-amber-400'}`} />
                {isActive ? 'Active' : 'Paused'}
              </Badge>
            </div>
            <div className="flex items-center gap-4">
              <span className="text-xs text-muted-foreground hidden sm:inline-flex items-center gap-1">
                <HiOutlineClock className="w-3.5 h-3.5" />
                {cronHuman}
              </span>
              <div className="flex items-center gap-2">
                <Label htmlFor="sample-toggle" className="text-[10px] text-[#666] tracking-wide uppercase cursor-pointer select-none">Sample Data</Label>
                <Switch id="sample-toggle" checked={showSampleData} onCheckedChange={setShowSampleData} />
              </div>
              <Button variant="ghost" size="icon" onClick={() => { setSettingsEmail(recipientEmail); setSettingsOpen(true) }} className="h-8 w-8 text-muted-foreground hover:text-foreground hover:bg-secondary">
                <HiOutlineCog className="w-4 h-4" />
              </Button>
            </div>
          </div>
        </header>

        {/* ===================== MAIN ===================== */}
        <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* ---------- LEFT COLUMN ---------- */}
            <div className="lg:col-span-4 space-y-4">
              {/* Quick Config */}
              <Card className="border-border bg-card">
                <CardHeader className="pb-2">
                  <CardTitle className="text-xs font-medium text-muted-foreground tracking-wide uppercase">Recipient</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center gap-2">
                    <HiOutlineMail className="w-4 h-4 text-[#666] shrink-0" />
                    <span className="text-sm text-foreground truncate">{recipientEmail || 'Not configured'}</span>
                    <Button variant="ghost" size="icon" onClick={() => { setSettingsEmail(recipientEmail); setSettingsOpen(true) }} className="h-6 w-6 text-[#666] hover:text-foreground hover:bg-secondary shrink-0 ml-auto">
                      <HiOutlineCog className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </CardContent>
              </Card>

              {/* Send Now */}
              <Card className="border-border bg-card">
                <CardContent className="pt-5 pb-5">
                  <Button onClick={handleSendNow} disabled={sending} className="w-full bg-primary text-primary-foreground hover:bg-primary/90 font-medium text-sm rounded-sm h-10 transition-colors">
                    {sending ? (
                      <span className="flex items-center gap-2">
                        <HiOutlineRefresh className="w-4 h-4 animate-spin" />
                        Generating digest...
                      </span>
                    ) : (
                      <span className="flex items-center gap-2">
                        <HiOutlineNewspaper className="w-4 h-4" />
                        Send Now
                      </span>
                    )}
                  </Button>
                  {sendStatus && (
                    <p className={`text-xs mt-3 flex items-center gap-1 ${sendStatus.type === 'success' ? 'text-emerald-400' : 'text-red-400'}`}>
                      {sendStatus.type === 'success' ? <HiOutlineCheck className="w-3.5 h-3.5 shrink-0" /> : <HiOutlineX className="w-3.5 h-3.5 shrink-0" />}
                      {sendStatus.message}
                    </p>
                  )}
                  <p className="text-[10px] text-[#666] mt-2 leading-relaxed">Triggers the AI News Coordinator to search for the latest AI news and email a digest immediately.</p>
                </CardContent>
              </Card>

              {/* Schedule Status */}
              <Card className="border-border bg-card">
                <CardHeader className="pb-2">
                  <CardTitle className="text-xs font-medium text-muted-foreground tracking-wide uppercase">Schedule</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {schedulerLoading && !scheduleData ? (
                    <div className="space-y-2">
                      <Skeleton className="h-3 w-full bg-secondary rounded-sm" />
                      <Skeleton className="h-3 w-2/3 bg-secondary rounded-sm" />
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-muted-foreground">Frequency</span>
                        <span className="text-xs text-foreground font-medium">{cronHuman}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-muted-foreground">Status</span>
                        <span className={`text-xs font-medium ${isActive ? 'text-emerald-400' : 'text-amber-400'}`}>{isActive ? 'Running' : 'Paused'}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-muted-foreground">Next run</span>
                        <span className="text-xs text-foreground">{formatRelativeTime(scheduleData?.next_run_time)}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-muted-foreground">Last run</span>
                        <span className="text-xs text-foreground">{formatRelativeTime(scheduleData?.last_run_at)}</span>
                      </div>
                      <Separator className="bg-border" />
                      <Button variant="outline" size="sm" onClick={handleToggleSchedule} disabled={scheduleToggling} className="w-full text-xs h-8 border-border bg-transparent text-foreground hover:bg-secondary rounded-sm">
                        {scheduleToggling ? (
                          <HiOutlineRefresh className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                        ) : isActive ? (
                          <HiOutlinePause className="w-3.5 h-3.5 mr-1.5" />
                        ) : (
                          <HiOutlinePlay className="w-3.5 h-3.5 mr-1.5" />
                        )}
                        {isActive ? 'Pause Schedule' : 'Resume Schedule'}
                      </Button>
                    </>
                  )}
                  {schedulerError && <p className="text-xs text-red-400">{schedulerError}</p>}
                </CardContent>
              </Card>

              {/* Execution Logs */}
              <Card className="border-border bg-card">
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-xs font-medium text-muted-foreground tracking-wide uppercase">Recent Executions</CardTitle>
                    <Button variant="ghost" size="icon" onClick={loadLogs} disabled={logsLoading} className="h-6 w-6 text-[#666] hover:text-foreground hover:bg-secondary">
                      <HiOutlineRefresh className={`w-3 h-3 ${logsLoading ? 'animate-spin' : ''}`} />
                    </Button>
                  </div>
                </CardHeader>
                <CardContent>
                  {logsLoading && executionLogs.length === 0 ? (
                    <div className="space-y-2">
                      <Skeleton className="h-3 w-full bg-secondary rounded-sm" />
                      <Skeleton className="h-3 w-full bg-secondary rounded-sm" />
                    </div>
                  ) : executionLogs.length === 0 ? (
                    <p className="text-xs text-[#666]">No executions recorded yet.</p>
                  ) : (
                    <div className="space-y-1 max-h-40 overflow-y-auto">
                      {executionLogs.slice(0, 5).map((log, idx) => (
                        <div key={log?.id ?? `log-${idx}`} className="flex items-center justify-between py-1.5">
                          <span className="text-[10px] text-muted-foreground">{formatTimestamp(log?.executed_at)}</span>
                          <span className={`text-[10px] font-medium ${log?.success ? 'text-emerald-400' : 'text-red-400'}`}>
                            {log?.success ? 'OK' : 'Fail'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Agent Info */}
              <Card className="border-border bg-card">
                <CardHeader className="pb-2">
                  <CardTitle className="text-xs font-medium text-muted-foreground tracking-wide uppercase">Agents</CardTitle>
                </CardHeader>
                <CardContent className="space-y-0">
                  <AgentStatusRow name="AI News Coordinator" purpose="Manager -- orchestrates research and email" isActive={activeAgentId === COORDINATOR_AGENT_ID} />
                  <Separator className="bg-[#1f1f1f]" />
                  <AgentStatusRow name="AI News Research Agent" purpose="Searches the web for latest AI news" isActive={activeAgentId === RESEARCH_AGENT_ID} />
                  <Separator className="bg-[#1f1f1f]" />
                  <AgentStatusRow name="Email Composer & Sender" purpose="Formats and sends digest via Gmail" isActive={activeAgentId === EMAIL_AGENT_ID} />
                </CardContent>
              </Card>
            </div>

            {/* ---------- RIGHT COLUMN ---------- */}
            <div className="lg:col-span-8">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-medium text-foreground tracking-wide">Digest History</h2>
                <span className="text-xs text-[#666]">{displayDigests.length} digest{displayDigests.length !== 1 ? 's' : ''}</span>
              </div>

              {schedulerLoading && displayDigests.length === 0 && !showSampleData ? (
                <div className="space-y-3">
                  <SkeletonCard />
                  <SkeletonCard />
                  <SkeletonCard />
                </div>
              ) : displayDigests.length === 0 ? (
                <Card className="border-border bg-card">
                  <CardContent className="flex flex-col items-center justify-center py-16">
                    <div className="w-12 h-12 rounded-full bg-secondary flex items-center justify-center mb-4">
                      <HiOutlineInbox className="w-6 h-6 text-[#666]" />
                    </div>
                    <p className="text-sm text-muted-foreground text-center max-w-xs leading-relaxed">Your first AI news digest will arrive shortly. Sit tight!</p>
                    <p className="text-xs text-[#666] mt-2">Click &quot;Send Now&quot; to generate one immediately.</p>
                  </CardContent>
                </Card>
              ) : (
                <ScrollArea className="h-[calc(100vh-10rem)]">
                  <div className="space-y-3 pr-2">
                    {displayDigests.map((digest, idx) => (
                      <DigestCard
                        key={digest?.id ?? `digest-${idx}`}
                        digest={digest}
                        expanded={expandedId === digest?.id}
                        onToggle={() => setExpandedId(prev => prev === digest?.id ? null : digest?.id ?? null)}
                        onRetry={!showSampleData && digest?.email_sent === false ? () => handleRetry(digest.id) : undefined}
                        retrying={sending}
                      />
                    ))}
                  </div>
                </ScrollArea>
              )}
            </div>
          </div>
        </main>

        {/* ===================== SETTINGS SHEET ===================== */}
        <Sheet open={settingsOpen} onOpenChange={setSettingsOpen}>
          <SheetContent side="right" className="bg-[#0a0a0a] border-l border-border text-foreground w-full sm:max-w-sm">
            <SheetHeader className="mb-6">
              <SheetTitle className="text-sm font-semibold text-foreground tracking-wide">Settings</SheetTitle>
              <SheetDescription className="text-xs text-muted-foreground">Configure your AI News Pulse preferences.</SheetDescription>
            </SheetHeader>

            <div className="space-y-6">
              {/* Email */}
              <div className="space-y-2">
                <Label htmlFor="settings-email" className="text-xs text-muted-foreground tracking-wide uppercase">Recipient Email</Label>
                <Input
                  id="settings-email"
                  type="email"
                  placeholder="you@example.com"
                  value={settingsEmail}
                  onChange={(e) => setSettingsEmail(e.target.value)}
                  className="bg-secondary border-[#333] text-foreground placeholder:text-[#666] text-sm h-9 rounded-sm focus-visible:ring-foreground"
                />
              </div>

              {/* Frequency info */}
              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground tracking-wide uppercase">Frequency</Label>
                <div className="bg-secondary border border-[#333] rounded-sm px-3 py-2">
                  <p className="text-sm text-foreground">{cronHuman}</p>
                  <p className="text-[10px] text-[#666] mt-0.5">Cron: {CRON_EXPRESSION}</p>
                </div>
              </div>

              {/* Schedule toggle */}
              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground tracking-wide uppercase">Schedule</Label>
                <div className="flex items-center justify-between bg-secondary border border-[#333] rounded-sm px-3 py-2.5">
                  <div>
                    <p className="text-sm text-foreground">{isActive ? 'Active' : 'Paused'}</p>
                    <p className="text-[10px] text-[#666]">{isActive ? 'Schedule is running' : 'Schedule is paused'}</p>
                  </div>
                  <Switch
                    checked={isActive}
                    onCheckedChange={handleToggleSchedule}
                    disabled={scheduleToggling}
                  />
                </div>
              </div>

              <Separator className="bg-border" />

              {/* Save */}
              <Button onClick={handleSaveSettings} className="w-full bg-primary text-primary-foreground hover:bg-primary/90 font-medium text-sm h-9 rounded-sm">
                {settingsSaved ? (
                  <span className="flex items-center gap-1.5">
                    <HiOutlineCheck className="w-4 h-4" /> Saved
                  </span>
                ) : (
                  'Save Settings'
                )}
              </Button>
            </div>
          </SheetContent>
        </Sheet>
      </div>
    </ErrorBoundary>
  )
}
