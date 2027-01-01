export type StatusTone = 'success' | 'active' | 'warning' | 'critical' | 'neutral';
const tones: Record<string, StatusTone> = {
  valid:'success', completed:'success', available:'success', onboard:'success', preferred:'success', enough:'success', 'in stock':'success', 'all clear':'success', 'no expiry flags':'success', 'not due':'success', 'signed off':'success', confirmed:'success', resolved:'success', current:'success', green:'success',
  received:'active', verified:'active', noted:'active', approved:'active', active:'active', scheduled:'active', 'lowest price':'active', 'on a job':'active', 'in progress':'active', 'order requested':'active',
  submitted:'warning', 'pending approval':'warning', 'problem reported':'warning', 'sent back':'warning', pending:'warning', 'needs attention':'warning', 'needs review':'warning', 'expiring soon':'warning', 'due soon':'warning', 'due now':'warning', 'low stock':'warning', 'out of stock':'warning', 'shore relief':'warning', 'in dry dock':'warning', amber:'warning',
  expired:'critical', overdue:'critical', 'out of service':'critical', critical:'critical', red:'critical',
  draft:'neutral', sample:'neutral', 'not recorded':'neutral', 'no expiry':'neutral', unknown:'neutral',
};
export function statusTone(status: string): StatusTone { return tones[status.trim().toLowerCase()] || 'neutral'; }
