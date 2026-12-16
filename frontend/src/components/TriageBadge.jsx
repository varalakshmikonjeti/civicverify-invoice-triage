import { CheckCircle2, AlertTriangle, OctagonAlert, Clock, Flag, Ban } from 'lucide-react';

export function TriageBadge({ status }) {
  if (status === 'SAFE_TO_APPROVE') {
    return (
      <span className="badge badge-safe">
        <CheckCircle2 size={14} aria-hidden="true" />
        Safe to Approve
      </span>
    );
  }
  if (status === 'BLOCKED') {
    return (
      <span className="badge badge-block">
        <OctagonAlert size={14} aria-hidden="true" />
        Blocked / Do Not Pay
      </span>
    );
  }
  return (
    <span className="badge badge-warn">
      <AlertTriangle size={14} aria-hidden="true" />
      Needs Human Look
    </span>
  );
}

export function WorkflowBadge({ status }) {
  if (status === 'APPROVED') {
    return (
      <span className="badge badge-safe">
        <CheckCircle2 size={13} aria-hidden="true" />
        Approved
      </span>
    );
  }
  if (status === 'FLAGGED') {
    return (
      <span className="badge badge-warn">
        <Flag size={13} aria-hidden="true" />
        Flagged
      </span>
    );
  }
  if (status === 'REJECTED') {
    return (
      <span className="badge badge-block">
        <Ban size={13} aria-hidden="true" />
        Rejected
      </span>
    );
  }
  return (
    <span className="badge badge-neutral">
      <Clock size={13} aria-hidden="true" />
      Pending Review
    </span>
  );
}
