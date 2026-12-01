'use client'

import { useState, useEffect } from 'react'
import { UserPlus, Shield, Mail, Calendar, UserCheck, Settings2, DollarSign, History, Plus, Trash2, ChevronDown, ChevronUp } from 'lucide-react'
import { createClient } from '@/utils/supabase/client'
import { getRepSalaryForDate, SalaryAdjustment } from '@/utils/salary'

interface UserProfile {
  id: string
  email: string
  role: string
  created_at: string
}

interface SalesRep {
  id: string
  name: string
  is_eligible: boolean
  weekly_salary: number
  start_date?: string | null
}

export default function AdminPage() {
  const [email, setEmail] = useState('')
  const [users, setUsers] = useState<UserProfile[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [isFetching, setIsFetching] = useState(true)
  const [message, setMessage] = useState<{ text: string, type: 'success' | 'error' } | null>(null)
  
  const [reps, setReps] = useState<SalesRep[]>([])
  const [salaryAdjustments, setSalaryAdjustments] = useState<SalaryAdjustment[]>([])
  const [expandedRepId, setExpandedRepId] = useState<string | null>(null)
  const [adjMode, setAdjMode] = useState<'ongoing' | 'leave'>('ongoing')
  const [adjEffectiveDate, setAdjEffectiveDate] = useState('')
  const [adjEndDate, setAdjEndDate] = useState('')
  const [adjSalary, setAdjSalary] = useState('')
  const [adjNote, setAdjNote] = useState('')
  const [adjError, setAdjError] = useState<string | null>(null)
  const [isSavingAdj, setIsSavingAdj] = useState(false)
  const [newRepName, setNewRepName] = useState('')
  const [newRepStartDate, setNewRepStartDate] = useState('')
  const [isAddingRep, setIsAddingRep] = useState(false)

  const [constants, setConstants] = useState({
    id: 1,
    cost_per_ppc_click: 1.37,
    cost_per_call: 17.42,
    cost_per_sale: 76.84,
    average_sale_value: 473.60,
    paid_ad_sales_pct: 12.5,
    cost_of_goods_pct: 30.0,
    commission_pct: 10.0,
    organic_visits_pct: 66.0,
  })
  const [isSaving, setIsSaving] = useState(false)
  const [constantsMessage, setConstantsMessage] = useState<{ text: string, type: 'success' | 'error' } | null>(null)

  useEffect(() => {
    fetchUsers()
    fetchConstants()
    fetchReps()
  }, [])

  async function fetchReps() {
    const supabase = createClient()
    const [{ data: repsData }, { data: adjData }] = await Promise.all([
      supabase.from('sales_reps').select('*').order('name'),
      supabase
        .from('sales_rep_salary_adjustments')
        .select('*')
        .order('effective_date', { ascending: false })
        .order('created_at', { ascending: false }),
    ])
    if (repsData) setReps(repsData)
    if (adjData) setSalaryAdjustments(adjData)
  }

  function getTodayDateStr() {
    const now = new Date()
    const y = now.getFullYear()
    const m = String(now.getMonth() + 1).padStart(2, '0')
    const d = String(now.getDate()).padStart(2, '0')
    return `${y}-${m}-${d}`
  }

  function toggleScheduleDrawer(rep: SalesRep) {
    if (expandedRepId === rep.id) {
      setExpandedRepId(null)
      return
    }
    setExpandedRepId(rep.id)
    setAdjMode('ongoing')
    setAdjEffectiveDate(getTodayDateStr())
    setAdjEndDate('')
    setAdjSalary(String(getRepSalaryForDate(rep, salaryAdjustments, getTodayDateStr())))
    setAdjNote('')
    setAdjError(null)
  }

  function handleAdjModeChange(mode: 'ongoing' | 'leave', rep: SalesRep) {
    setAdjMode(mode)
    setAdjError(null)
    if (mode === 'leave') {
      setAdjSalary('0')
      if (!adjNote.trim()) setAdjNote('Leave of Absence')
    } else {
      setAdjSalary(String(getRepSalaryForDate(rep, salaryAdjustments, getTodayDateStr())))
      if (adjNote === 'Leave of Absence') setAdjNote('')
    }
  }

  async function handleAddAdjustment(e: React.FormEvent, repId: string) {
    e.preventDefault()
    setAdjError(null)
    if (!adjEffectiveDate) {
      setAdjError('Effective date is required.')
      return
    }
    if (adjMode === 'leave' && adjEndDate && adjEndDate < adjEffectiveDate) {
      setAdjError('End date must be on or after the start date.')
      return
    }
    const parsedSalary = parseFloat(adjSalary)
    if (Number.isNaN(parsedSalary) || parsedSalary < 0) {
      setAdjError('Enter a valid non-negative weekly salary.')
      return
    }

    setIsSavingAdj(true)
    const supabase = createClient()
    const { error } = await supabase.from('sales_rep_salary_adjustments').insert([{
      rep_id: repId,
      weekly_salary: parsedSalary,
      effective_date: adjEffectiveDate,
      end_date: adjMode === 'leave' ? (adjEndDate || null) : null,
      note: adjNote.trim() || null,
    }])

    if (error) {
      setAdjError(error.message)
    } else {
      setAdjEndDate('')
      setAdjNote('')
      await fetchReps()
    }
    setIsSavingAdj(false)
  }

  async function handleDeleteAdjustment(adjId: string) {
    const supabase = createClient()
    const { error } = await supabase.from('sales_rep_salary_adjustments').delete().eq('id', adjId)
    if (error) {
      setAdjError(error.message)
    } else {
      await fetchReps()
    }
  }

  async function toggleRepEligibility(id: string, currentStatus: boolean) {
    const supabase = createClient()
    await supabase.from('sales_reps').update({ is_eligible: !currentStatus }).eq('id', id)
    fetchReps()
  }

  async function updateRepSalary(id: string, salary: number) {
    const supabase = createClient()
    await supabase.from('sales_reps').update({ weekly_salary: salary }).eq('id', id)
    fetchReps()
  }

  async function updateRepStartDate(id: string, startDate: string | null) {
    const supabase = createClient()
    await supabase.from('sales_reps').update({ start_date: startDate || null }).eq('id', id)
    fetchReps()
  }

  async function handleAddRep(e: React.FormEvent) {
    e.preventDefault()
    if (!newRepName.trim()) return
    setIsAddingRep(true)
    const supabase = createClient()
    await supabase.from('sales_reps').insert([{
      name: newRepName.trim(),
      is_eligible: true,
      weekly_salary: 1000,
      start_date: newRepStartDate || null
    }])
    setNewRepName('')
    setNewRepStartDate('')
    setIsAddingRep(false)
    fetchReps()
  }

  async function fetchConstants() {
    const supabase = createClient()
    const { data } = await supabase.from('projection_constants').select('*').eq('id', 1).single()
    if (data) setConstants(data)
  }

  async function handleSaveConstants(e: React.FormEvent) {
    e.preventDefault()
    setIsSaving(true)
    setConstantsMessage(null)
    const supabase = createClient()
    const { error } = await supabase.from('projection_constants').upsert(constants)
    if (error) {
      setConstantsMessage({ text: error.message, type: 'error' })
    } else {
      setConstantsMessage({ text: 'Constants saved securely.', type: 'success' })
      setTimeout(() => setConstantsMessage(null), 3000)
    }
    setIsSaving(false)
  }

  async function fetchUsers() {
    try {
      const res = await fetch('/api/admin/users')
      const data = await res.json()
      if (data.users) setUsers(data.users)
    } catch (err) {
      console.error('Failed to fetch users', err)
    } finally {
      setIsFetching(false)
    }
  }

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault()
    setIsLoading(true)
    setMessage(null)

    try {
      const res = await fetch('/api/admin/invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email })
      })
      const data = await res.json()

      if (res.ok) {
        setMessage({ text: data.message, type: 'success' })
        setEmail('')
        fetchUsers() // Refresh list
      } else {
        setMessage({ text: data.error, type: 'error' })
      }
    } catch (err) {
      setMessage({ text: 'Internal Server Error', type: 'error' })
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-display font-medium text-on-surface">Space Control</h1>
          <p className="text-on-surface-variant mt-1">Manage personnel and dispatch secure access invitations.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Invite Form */}
        <div className="lg:col-span-1 bg-surface-container p-6 rounded-xl border border-outline-variant/10 shadow-sm h-fit">
          <div className="flex items-center space-x-2 mb-6">
            <UserPlus size={20} className="text-primary" />
            <h2 className="text-lg font-medium text-on-surface">Invite New Analyst</h2>
          </div>
          
          <form onSubmit={handleInvite} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-on-surface-variant uppercase tracking-wider mb-2">Email Address</label>
              <div className="relative">
                <Mail size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant/50" />
                <input 
                  type="email" 
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-surface-container-low text-on-surface rounded-lg pl-10 pr-4 py-3 focus:outline-none focus:ring-1 focus:ring-primary/50 transition-all ghost-border text-sm"
                  placeholder="analyst@fps.com"
                  required
                />
              </div>
            </div>

            {message && (
              <div className={`p-3 rounded-lg text-xs font-medium border ${
                message.type === 'success' ? 'bg-primary/10 text-primary border-primary/20' : 'bg-error/10 text-error border-error/20'
              }`}>
                {message.text}
              </div>
            )}

            <button 
              type="submit" 
              disabled={isLoading}
              className="w-full primary-btn py-3 text-sm flex items-center justify-center space-x-2 disabled:opacity-50"
            >
              <span>{isLoading ? 'Dispatching...' : 'Dispatch Invitation'}</span>
            </button>
          </form>
        </div>

        {/* User List */}
        <div className="lg:col-span-2 bg-surface-container p-6 rounded-xl border border-outline-variant/10 shadow-sm overflow-hidden">
          <div className="flex items-center space-x-2 mb-6">
            <Shield size={20} className="text-primary" />
            <h2 className="text-lg font-medium text-on-surface">Active Personnel</h2>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-outline-variant/10">
                  <th className="pb-4 pt-2 px-2 text-xs font-medium text-on-surface-variant uppercase tracking-wider">Identity</th>
                  <th className="pb-4 pt-2 px-2 text-xs font-medium text-on-surface-variant uppercase tracking-wider">Clearance</th>
                  <th className="pb-4 pt-2 px-2 text-xs font-medium text-on-surface-variant uppercase tracking-wider">Enlisted</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/10">
                {isFetching ? (
                  Array(3).fill(0).map((_, i) => (
                    <tr key={i} className="animate-pulse">
                      <td className="py-4 px-2 h-14 bg-surface-container-low/20"></td>
                      <td className="py-4 px-2 h-14 bg-surface-container-low/20"></td>
                      <td className="py-4 px-2 h-14 bg-surface-container-low/20"></td>
                    </tr>
                  ))
                ) : users.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-8 text-center text-on-surface-variant text-sm">No personnel records found.</td>
                  </tr>
                ) : (
                  users.map((user) => (
                    <tr key={user.id} className="hover:bg-surface-container-low/30 transition-colors group">
                      <td className="py-4 px-2">
                        <div className="flex items-center space-x-3">
                          <div className="w-8 h-8 rounded-full bg-surface-container-high flex items-center justify-center">
                            <UserCheck size={14} className="text-on-surface-variant" />
                          </div>
                          <span className="text-sm font-medium text-on-surface">{user.email}</span>
                        </div>
                      </td>
                      <td className="py-4 px-2">
                        <span className={`px-2 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                          user.role === 'admin' ? 'bg-primary/10 text-primary border-primary/20' : 'bg-on-surface-variant/10 text-on-surface-variant border-on-surface-variant/20'
                        }`}>
                          {user.role}
                        </span>
                      </td>
                      <td className="py-4 px-2 text-xs text-on-surface-variant">
                        <div className="flex items-center space-x-1">
                          <Calendar size={12} />
                          <span>{new Date(user.created_at).toLocaleDateString()}</span>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Sales Representative Directory */}
        <div className="lg:col-span-3 bg-surface-container p-6 rounded-xl border border-outline-variant/10 shadow-sm overflow-hidden mb-2">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
            <div className="flex items-center space-x-2">
              <UserCheck size={20} className="text-primary" />
              <h2 className="text-lg font-medium text-on-surface">Sales Representatives</h2>
              <p className="text-xs text-on-surface-variant ml-4 uppercase tracking-wider font-bold">Commission Eligibility</p>
            </div>
            <form onSubmit={handleAddRep} className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <input
                type="text"
                placeholder="New Rep Name..."
                value={newRepName}
                onChange={(e) => setNewRepName(e.target.value)}
                className="bg-surface-container-low text-on-surface rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-primary/50 border border-outline-variant/20"
              />
              <input
                type="date"
                title="Start Date (Optional)"
                value={newRepStartDate}
                onChange={(e) => setNewRepStartDate(e.target.value)}
                className="bg-surface-container-low text-on-surface rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-primary/50 border border-outline-variant/20"
              />
              <button
                type="submit"
                disabled={isAddingRep || !newRepName.trim()}
                className="px-3 py-1.5 text-xs font-bold rounded-lg bg-primary text-on-primary hover:bg-primary/90 transition-colors disabled:opacity-50"
              >
                {isAddingRep ? 'Adding...' : 'Add Rep'}
              </button>
            </form>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-start">
            {reps.map(rep => {
              const repAdjustments = salaryAdjustments.filter(a => a.rep_id === rep.id)
              const todayStr = getTodayDateStr()
              const effectiveSalary = getRepSalaryForDate(rep, repAdjustments, todayStr)
              const isExpanded = expandedRepId === rep.id

              return (
              <div key={rep.id} className="flex flex-col gap-2 p-3 border border-outline-variant/20 rounded-md bg-surface-container-low/50">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-sm font-medium text-on-surface truncate">{rep.name}</span>
                    <span
                      title="Current effective weekly salary as of today"
                      className={`px-2 py-0.5 rounded text-[10px] font-bold whitespace-nowrap border ${
                        effectiveSalary === 0
                          ? 'bg-error/10 text-error border-error/20'
                          : 'bg-surface-container-high text-on-surface-variant border-outline-variant/20'
                      }`}
                    >
                      {effectiveSalary === 0 ? '$0/wk (Off)' : `$${effectiveSalary.toLocaleString()}/wk`}
                    </span>
                  </div>
                  <button
                    onClick={() => toggleRepEligibility(rep.id, rep.is_eligible)}
                    className={`px-3 py-1 text-xs font-bold rounded-full transition-colors border shrink-0 ${
                      rep.is_eligible 
                        ? 'bg-primary/20 text-primary border-primary/30 hover:bg-error/20 hover:text-error hover:border-error/30' 
                        : 'bg-surface-container-high text-on-surface-variant border-outline-variant/30 hover:bg-primary/20 hover:text-primary hover:border-primary/30'
                    }`}
                  >
                    {rep.is_eligible ? 'ELIGIBLE' : 'INELIGIBLE'}
                  </button>
                </div>
                <div className="flex items-center gap-2 mt-1">
                   <label
                     title="Base weekly salary used prior to any dated adjustments"
                     className="text-[10px] text-on-surface-variant uppercase tracking-wider font-bold whitespace-nowrap"
                   >
                     Base Salary
                   </label>
                   <div className="relative flex-1">
                     <DollarSign size={12} className="absolute left-2 top-1/2 -translate-y-1/2 text-on-surface-variant" />
                     <input
                       type="number"
                       id={`salary-input-${rep.id}`}
                       defaultValue={rep.weekly_salary}
                       className="w-full bg-background text-on-surface rounded-md pl-6 pr-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-primary/50 transition-all ghost-border"
                       placeholder="0.00"
                       onKeyDown={(e) => {
                         if (e.key === 'Enter') {
                           updateRepSalary(rep.id, parseFloat((e.target as HTMLInputElement).value) || 0)
                         }
                       }}
                     />
                   </div>
                   <button
                     onClick={() => {
                       const input = document.getElementById(`salary-input-${rep.id}`) as HTMLInputElement
                       if (input) updateRepSalary(rep.id, parseFloat(input.value) || 0)
                     }}
                     className="px-3 py-1.5 text-[10px] uppercase font-bold tracking-wider rounded bg-primary/10 text-primary border border-primary/20 hover:bg-primary/20 transition-colors"
                   >
                     Save
                   </button>
                </div>
                <div className="flex items-center gap-2 mt-1">
                  <label className="text-[10px] text-on-surface-variant uppercase tracking-wider font-bold whitespace-nowrap">Start Date</label>
                  <div className="relative flex-1">
                    <Calendar size={12} className="absolute left-2 top-1/2 -translate-y-1/2 text-on-surface-variant" />
                    <input
                      type="date"
                      id={`startdate-input-${rep.id}`}
                      defaultValue={rep.start_date || ''}
                      className="w-full bg-background text-on-surface rounded-md pl-6 pr-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-primary/50 transition-all ghost-border"
                    />
                  </div>
                  <button
                    onClick={() => {
                      const input = document.getElementById(`startdate-input-${rep.id}`) as HTMLInputElement
                      if (input) updateRepStartDate(rep.id, input.value || null)
                    }}
                    className="px-3 py-1.5 text-[10px] uppercase font-bold tracking-wider rounded bg-primary/10 text-primary border border-primary/20 hover:bg-primary/20 transition-colors"
                  >
                    Save
                  </button>
                </div>

                {/* Salary Schedule Toggle */}
                <button
                  type="button"
                  onClick={() => toggleScheduleDrawer(rep)}
                  className="mt-1 flex items-center justify-between w-full px-2.5 py-1.5 rounded bg-surface-container text-xs text-on-surface-variant hover:text-on-surface border border-outline-variant/20 transition-colors"
                >
                  <span className="flex items-center gap-1.5 font-medium">
                    <History size={12} className="text-primary" />
                    <span>Salary Adjustments ({repAdjustments.length})</span>
                  </span>
                  {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                </button>

                {/* Expandable Salary Schedule & Add Form */}
                {isExpanded && (
                  <div className="mt-1 pt-2 border-t border-outline-variant/20 space-y-3">
                    {repAdjustments.length > 0 ? (
                      <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                        {repAdjustments.map((adj) => (
                          <div
                            key={adj.id}
                            className="flex items-center justify-between gap-2 p-2 rounded bg-background border border-outline-variant/15 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-on-surface">
                                  ${Number(adj.weekly_salary).toLocaleString()}/wk
                                </span>
                                {adj.note && (
                                  <span className="px-1.5 py-0.5 rounded bg-primary/10 text-primary text-[10px] font-medium truncate">
                                    {adj.note}
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] text-on-surface-variant mt-0.5">
                                {adj.end_date
                                  ? `${adj.effective_date} → ${adj.end_date}`
                                  : `Effective ${adj.effective_date} onward`}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleDeleteAdjustment(adj.id)}
                              title="Remove adjustment"
                              className="p-1 rounded text-on-surface-variant hover:text-error hover:bg-error/10 transition-colors shrink-0"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[11px] text-on-surface-variant italic">
                        No dated adjustments yet. Base salary (${Number(rep.weekly_salary || 0).toLocaleString()}/wk) applies to all weeks.
                      </p>
                    )}

                    <form onSubmit={(e) => handleAddAdjustment(e, rep.id)} className="space-y-2 pt-2 border-t border-outline-variant/15">
                      <div className="flex gap-1 bg-background p-0.5 rounded-md border border-outline-variant/20">
                        <button
                          type="button"
                          onClick={() => handleAdjModeChange('ongoing', rep)}
                          className={`flex-1 py-1 text-[10px] font-bold uppercase tracking-wider rounded transition-colors ${
                            adjMode === 'ongoing'
                              ? 'bg-primary text-on-primary'
                              : 'text-on-surface-variant hover:text-on-surface'
                          }`}
                        >
                          Raise / Rate Change
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAdjModeChange('leave', rep)}
                          className={`flex-1 py-1 text-[10px] font-bold uppercase tracking-wider rounded transition-colors ${
                            adjMode === 'leave'
                              ? 'bg-primary text-on-primary'
                              : 'text-on-surface-variant hover:text-on-surface'
                          }`}
                        >
                          Leave / Date Range
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10px] text-on-surface-variant uppercase tracking-wider font-bold mb-1">
                            {adjMode === 'leave' ? 'Leave Start' : 'Effective Date'}
                          </label>
                          <input
                            type="date"
                            value={adjEffectiveDate}
                            onChange={(e) => setAdjEffectiveDate(e.target.value)}
                            required
                            className="w-full bg-background text-on-surface rounded px-2 py-1 text-xs ghost-border focus:outline-none focus:ring-1 focus:ring-primary/50"
                          />
                        </div>
                        {adjMode === 'leave' ? (
                          <div>
                            <label className="block text-[10px] text-on-surface-variant uppercase tracking-wider font-bold mb-1">
                              Return / End Date
                            </label>
                            <input
                              type="date"
                              value={adjEndDate}
                              onChange={(e) => setAdjEndDate(e.target.value)}
                              className="w-full bg-background text-on-surface rounded px-2 py-1 text-xs ghost-border focus:outline-none focus:ring-1 focus:ring-primary/50"
                            />
                          </div>
                        ) : (
                          <div>
                            <label className="block text-[10px] text-on-surface-variant uppercase tracking-wider font-bold mb-1">
                              New Weekly ($)
                            </label>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={adjSalary}
                              onChange={(e) => setAdjSalary(e.target.value)}
                              required
                              className="w-full bg-background text-on-surface rounded px-2 py-1 text-xs ghost-border focus:outline-none focus:ring-1 focus:ring-primary/50"
                              placeholder="0.00"
                            />
                          </div>
                        )}
                      </div>

                      {adjMode === 'leave' && (
                        <div>
                          <label className="block text-[10px] text-on-surface-variant uppercase tracking-wider font-bold mb-1">
                            Weekly Salary During Range ($)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={adjSalary}
                            onChange={(e) => setAdjSalary(e.target.value)}
                            required
                            className="w-full bg-background text-on-surface rounded px-2 py-1 text-xs ghost-border focus:outline-none focus:ring-1 focus:ring-primary/50"
                            placeholder="0.00"
                          />
                        </div>
                      )}

                      <div>
                        <input
                          type="text"
                          value={adjNote}
                          onChange={(e) => setAdjNote(e.target.value)}
                          placeholder={adjMode === 'leave' ? 'Note (e.g. Leave of Absence)' : 'Note (e.g. Annual Raise)'}
                          className="w-full bg-background text-on-surface rounded px-2 py-1 text-xs ghost-border focus:outline-none focus:ring-1 focus:ring-primary/50"
                        />
                      </div>

                      {adjError && (
                        <div className="p-2 rounded bg-error/10 text-error border border-error/20 text-[11px]">
                          {adjError}
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={isSavingAdj}
                        className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded bg-primary text-on-primary text-[11px] font-bold uppercase tracking-wider hover:bg-primary/90 transition-colors disabled:opacity-50"
                      >
                        <Plus size={12} />
                        <span>{isSavingAdj ? 'Saving...' : 'Add Adjustment'}</span>
                      </button>
                    </form>
                  </div>
                )}
              </div>
              )
            })}
            {reps.length === 0 && (
              <div className="text-sm text-on-surface-variant italic">No representatives synced from transactions yet.</div>
            )}
          </div>
        </div>

        {/* Projection Constants Builder */}
        <div className="lg:col-span-3 bg-surface-container p-6 rounded-xl border border-outline-variant/10 shadow-sm overflow-hidden mb-8">
          <div className="flex items-center space-x-2 mb-6">
            <Settings2 size={20} className="text-primary" />
            <h2 className="text-lg font-medium text-on-surface">Projection Constraints Simulator</h2>
          </div>
          
          <form onSubmit={handleSaveConstants} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <div>
              <label className="block text-xs font-medium text-on-surface-variant uppercase tracking-wider mb-2">Cost Per PPC Click</label>
              <div className="relative">
                <DollarSign size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant/50" />
                <input 
                  type="number" step="0.01"
                  value={constants.cost_per_ppc_click}
                  onChange={(e) => setConstants({ ...constants, cost_per_ppc_click: parseFloat(e.target.value) })}
                  className="w-full bg-surface-container-low text-on-surface rounded-lg pl-10 pr-4 py-3 focus:outline-none focus:ring-1 focus:ring-primary/50 text-sm"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-on-surface-variant uppercase tracking-wider mb-2">Cost Per Call</label>
              <div className="relative">
                <DollarSign size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant/50" />
                <input 
                  type="number" step="0.01"
                  value={constants.cost_per_call}
                  onChange={(e) => setConstants({ ...constants, cost_per_call: parseFloat(e.target.value) })}
                  className="w-full bg-surface-container-low text-on-surface rounded-lg pl-10 pr-4 py-3 focus:outline-none focus:ring-1 focus:ring-primary/50 text-sm"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-on-surface-variant uppercase tracking-wider mb-2">Cost Per Sale</label>
              <div className="relative">
                <DollarSign size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant/50" />
                <input 
                  type="number" step="0.01"
                  value={constants.cost_per_sale}
                  onChange={(e) => setConstants({ ...constants, cost_per_sale: parseFloat(e.target.value) })}
                  className="w-full bg-surface-container-low text-on-surface rounded-lg pl-10 pr-4 py-3 focus:outline-none focus:ring-1 focus:ring-primary/50 text-sm"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-on-surface-variant uppercase tracking-wider mb-2">Average Sale Value</label>
              <div className="relative">
                <DollarSign size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant/50" />
                <input 
                  type="number" step="0.01"
                  value={constants.average_sale_value}
                  onChange={(e) => setConstants({ ...constants, average_sale_value: parseFloat(e.target.value) })}
                  className="w-full bg-surface-container-low text-on-surface rounded-lg pl-10 pr-4 py-3 focus:outline-none focus:ring-1 focus:ring-primary/50 text-sm"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-on-surface-variant uppercase tracking-wider mb-2">Paid Ad Sales (%)</label>
              <input 
                type="number" step="0.1"
                value={constants.paid_ad_sales_pct}
                onChange={(e) => setConstants({ ...constants, paid_ad_sales_pct: parseFloat(e.target.value) })}
                className="w-full bg-surface-container-low text-on-surface rounded-lg px-4 py-3 focus:outline-none focus:ring-1 focus:ring-primary/50 text-sm"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-on-surface-variant uppercase tracking-wider mb-2">Cost Of Goods (%)</label>
              <input 
                type="number" step="0.1"
                value={constants.cost_of_goods_pct}
                onChange={(e) => setConstants({ ...constants, cost_of_goods_pct: parseFloat(e.target.value) })}
                className="w-full bg-surface-container-low text-on-surface rounded-lg px-4 py-3 focus:outline-none focus:ring-1 focus:ring-primary/50 text-sm"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-on-surface-variant uppercase tracking-wider mb-2">Commission (%)</label>
              <input 
                type="number" step="0.1"
                value={constants.commission_pct}
                onChange={(e) => setConstants({ ...constants, commission_pct: parseFloat(e.target.value) })}
                className="w-full bg-surface-container-low text-on-surface rounded-lg px-4 py-3 focus:outline-none focus:ring-1 focus:ring-primary/50 text-sm"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-on-surface-variant uppercase tracking-wider mb-2">Organic Visits (%)</label>
              <input 
                type="number" step="0.1"
                value={constants.organic_visits_pct}
                onChange={(e) => setConstants({ ...constants, organic_visits_pct: parseFloat(e.target.value) })}
                className="w-full bg-surface-container-low text-on-surface rounded-lg px-4 py-3 focus:outline-none focus:ring-1 focus:ring-primary/50 text-sm"
                required
              />
            </div>

            <div className="flex items-end md:col-span-2 lg:col-span-1">
              <button 
                type="submit" 
                disabled={isSaving}
                className="w-full primary-btn py-3 text-sm flex items-center justify-center space-x-2 disabled:opacity-50 h-[46px]"
              >
                <span>{isSaving ? 'Syncing...' : 'Update Constants'}</span>
              </button>
            </div>
            
            {constantsMessage && (
              <div className={`md:col-span-2 lg:col-span-4 p-3 rounded-lg text-xs font-medium border ${
                constantsMessage.type === 'success' ? 'bg-primary/10 text-primary border-primary/20' : 'bg-error/10 text-error border-error/20'
              }`}>
                {constantsMessage.text}
              </div>
            )}
          </form>
        </div>
      </div>
    </div>
  )
}
