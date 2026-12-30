import { useState } from 'react'
import { ObserveDialog } from '@/features/observations/ObserveDialog'
import { toApiError } from '@/lib/api'
import { Alert, Button, ButtonLink, Dialog, showToast } from '@/ui'
import { cancelRequest, declineRequest, type ObservationRequest } from './api'
import { useRequests } from './store'
import { Ticket } from './Ticket'

/** A ticket with what its reader can do: answer or decline it as a scout, cancel it as a recruiter. */
export function RequestTicket({ request: r }: { request: ObservationRequest }) {
  const { load, put, remove } = useRequests.getState()
  const [observing, setObserving] = useState<(() => Promise<void>) | null>(null)
  const [declining, setDeclining] = useState<(() => Promise<void>) | null>(null)
  const [busy, setBusy] = useState(false)

  const cancel = async (tear: () => Promise<void>) => {
    setBusy(true)
    try {
      await cancelRequest(r.id)
      if (r.status === 'OPEN') await tear()
      remove(r.id)
      showToast(r.status === 'OPEN' ? 'Demande annulée.' : 'Demande retirée.')
    } catch (e) {
      showToast(toApiError(e).message)
      setBusy(false)
    }
  }

  return (
    <>
      <Ticket request={r} actions={(tear) => r.received && r.status === 'OPEN' ? (
        <>
          <Button size="sm" onClick={() => setObserving(() => tear)}>Répondre</Button>
          <Button size="sm" variant="ghost" onClick={() => setDeclining(() => tear)}>Je ne peux pas</Button>
        </>
      ) : r.status === 'DONE' ? <ButtonLink size="sm" variant="secondary" to={`/players/${r.playerId}#stade`}>Lire l’observation</ButtonLink>
        : !r.received ? <Button size="sm" variant="ghost" loading={busy} onClick={() => void cancel(tear)}>{r.status === 'OPEN' ? 'Annuler la demande' : 'Retirer'}</Button> : null} />
      {observing && <ObserveDialog player={{ id: r.playerId, name: r.playerName }} matchLabel={r.matchLabel} question={r.question}
        onClose={() => setObserving(null)} onSent={() => void observing().then(load)} />}
      {declining && <DeclineDialog request={r} onClose={() => setDeclining(null)} onDone={(answer) => void declining().then(() => put(answer))} />}
    </>
  )
}

function DeclineDialog({ request: r, onClose, onDone }: { request: ObservationRequest; onClose: () => void; onDone: (r: ObservationRequest) => void }) {
  const [reason, setReason] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const send = async () => {
    setSending(true)
    try {
      const answer = await declineRequest(r.id, reason)
      onClose()
      onDone(answer)
    } catch (e) {
      setError(toApiError(e).message)
      setSending(false)
    }
  }
  return (
    <Dialog title="Vous ne pouvez pas y aller ?" onClose={onClose} locked={sending}>
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void send() }}>
        <label className="grid gap-2">
          <span className="text-sm font-semibold">Dites pourquoi à {r.requester} (facultatif)</span>
          <textarea className="sh-input" rows={2} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
        </label>
        {error && <Alert>{error}</Alert>}
        <div className="flex justify-end gap-2"><Button variant="ghost" onClick={onClose} disabled={sending}>Garder la demande</Button><Button variant="danger" type="submit" loading={sending}>Refuser</Button></div>
      </form>
    </Dialog>
  )
}
