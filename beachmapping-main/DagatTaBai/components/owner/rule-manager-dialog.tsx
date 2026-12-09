'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { OwnerModalPortal } from '@/components/owner/modal-portal';

export interface BeachRule {
	id: string;
	type: 'do' | 'dont';
	title: string;
	description: string;
	category: string;
}

type DialogMode = 'add' | 'edit' | 'delete';
type ToastKind = 'success' | 'delete';

interface BeachRulesManagerProps {
	rules: BeachRule[];
	persistRules: (rules: BeachRule[]) => Promise<boolean>;
	onRulesChange: (rules: BeachRule[]) => void;
	onToast: (message: string, type: ToastKind) => void;
}

export function BeachRulesManager({ rules, persistRules, onRulesChange, onToast }: BeachRulesManagerProps) {
	const [dialog, setDialog] = useState<{ mode: DialogMode; rule: BeachRule } | null>(null);
	const [busyRuleId, setBusyRuleId] = useState<string | null>(null);
	const triggerRef = useRef<HTMLButtonElement | null>(null);

	function openDialog(mode: DialogMode, rule: BeachRule, trigger: HTMLButtonElement) {
		triggerRef.current = trigger;
		setDialog({ mode, rule });
	}

	async function saveRule(nextRule: BeachRule) {
		if (!dialog) return false;
		const savedRule: BeachRule = {
			...nextRule,
			id: dialog.mode === 'edit' ? dialog.rule.id : `rule-${Date.now()}`,
			category: dialog.mode === 'edit' ? dialog.rule.category : 'General',
		};
		const nextRules = dialog.mode === 'edit'
			? rules.map((rule) => rule.id === savedRule.id ? savedRule : rule)
			: [...rules, savedRule];

		setBusyRuleId(savedRule.id);
		let success = false;
		try {
			success = await persistRules(nextRules);
		} finally {
			setBusyRuleId(null);
		}
		if (!success) return false;

		onRulesChange(nextRules);
		setDialog(null);
		onToast(dialog.mode === 'edit' ? 'Guideline updated' : 'Guideline added', 'success');
		return true;
	}

	async function deleteRule(ruleId: string) {
		const nextRules = rules.filter((rule) => rule.id !== ruleId);
		setBusyRuleId(ruleId);
		let success = false;
		try {
			success = await persistRules(nextRules);
		} finally {
			setBusyRuleId(null);
		}
		if (!success) return false;

		onRulesChange(nextRules);
		setDialog(null);
		onToast('Guideline deleted', 'delete');
		return true;
	}

	function renderColumn(type: BeachRule['type']) {
		const isDos = type === 'do';
		const list = rules.filter((rule) => rule.type === type);
		const listName = isDos ? 'Do’s' : 'Don’ts';
		const countLabel = isDos ? 'guidelines' : 'restrictions';

		return (
			<section className={`ui-card rules-column ${isDos ? 'rules-column-dos' : 'rules-column-donts'}`} aria-labelledby={`rules-${type}-heading`}>
				<header className="rules-column-header">
					<div className="rules-column-heading-group">
						<h2 id={`rules-${type}-heading`} className="rules-column-title">{listName}</h2>
						<span className={`rules-count-pill ${isDos ? 'rules-count-success' : 'rules-count-danger'}`}>
							{list.length} {countLabel}
						</span>
					</div>
					<button
						type="button"
						className="btn-secondary rules-add-button"
						data-rule-add-button={type}
						aria-label={`Add to ${listName}`}
						onClick={(event) => openDialog('add', { id: '', type, title: '', description: '', category: 'General' }, event.currentTarget)}
					>
						Add
					</button>
				</header>

				{list.length ? (
					<ol className="rules-list">
						{list.map((rule, index) => (
							<li className="rules-row" key={rule.id}>
								<span className="rules-row-number" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
								<div className="rules-row-content">
									<div className="rules-row-heading">
										<h3 className="rules-row-title">{rule.title}</h3>
										<div className="rules-row-actions">
											<button
												type="button"
												className="btn-secondary rules-row-button rules-edit-button"
												aria-label={`Edit: ${rule.title}`}
												disabled={busyRuleId === rule.id}
												onClick={(event) => openDialog('edit', rule, event.currentTarget)}
											>
												Edit
											</button>
											<button
												type="button"
												className="rules-row-button rules-delete-button"
												aria-label={`Delete: ${rule.title}`}
												disabled={busyRuleId === rule.id}
												onClick={(event) => openDialog('delete', rule, event.currentTarget)}
											>
												Delete
											</button>
										</div>
									</div>
									<p className="rules-row-description">{rule.description}</p>
								</div>
							</li>
						))}
					</ol>
				) : (
					<p className="rules-empty-state">No {countLabel} yet. Add the first one.</p>
				)}
			</section>
		);
	}

	return (
		<div className="rules-manager-container">
			<div className="rules-manager-grid">
				{renderColumn('do')}
				{renderColumn('dont')}
			</div>
			{dialog && (
				<RuleDialog
					key={`${dialog.mode}-${dialog.rule.id || dialog.rule.type}`}
					mode={dialog.mode}
					rule={dialog.rule}
					openerRef={triggerRef}
					onClose={() => setDialog(null)}
					onSave={saveRule}
					onDelete={deleteRule}
				/>
			)}
		</div>
	);
}

interface RuleDialogProps {
	mode: DialogMode;
	rule: BeachRule;
	openerRef: { current: HTMLButtonElement | null };
	onClose: () => void;
	onSave: (rule: BeachRule) => Promise<boolean>;
	onDelete: (ruleId: string) => Promise<boolean>;
}

function RuleDialog({ mode, rule, openerRef, onClose, onSave, onDelete }: RuleDialogProps) {
	const [draft, setDraft] = useState(rule);
	const [saving, setSaving] = useState(false);
	const [requestError, setRequestError] = useState('');
	const dialogRef = useRef<HTMLDivElement>(null);
	const titleRef = useRef<HTMLInputElement>(null);
	const closeRef = useRef<() => void>(() => {});
	const isEditing = mode === 'edit';
	const isDeleting = mode === 'delete';
	const titleError = draft.title.trim() ? '' : 'Title is required';
	const descriptionError = draft.description.trim() ? '' : 'Description is required';
	const isDirty = draft.title !== rule.title || draft.description !== rule.description;
	const listName = rule.type === 'do' ? 'Do’s' : 'Don’ts';
	const dialogTitle = isDeleting ? 'Delete this guideline?' : isEditing ? 'Edit guideline' : rule.type === 'do' ? 'Add guideline' : 'Add restriction';

	const setTitleRef = useCallback((element: HTMLInputElement | null) => {
		titleRef.current = element;
		if (element) element.focus({ preventScroll: true });
	}, []);
	const setCancelRef = useCallback((element: HTMLButtonElement | null) => {
		if (element && isDeleting) element.focus({ preventScroll: true });
	}, [isDeleting]);

	function requestClose() {
		if (saving) return;
		if (isEditing && isDirty && !window.confirm('Discard your unsaved changes?')) return;
		onClose();
	}

	useEffect(() => {
		const previousOverflow = document.body.style.overflow;
		const opener = openerRef.current;
		document.body.style.overflow = 'hidden';

		const handleKeyDown = (event: KeyboardEvent) => {
			if (event.key === 'Escape') {
				event.preventDefault();
				closeRef.current();
				return;
			}
			if (event.key !== 'Tab' || !dialogRef.current) return;

			const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(
				'button:not(:disabled), input:not(:disabled), textarea:not(:disabled)',
			));
			if (!focusable.length) return;
			const first = focusable[0];
			const last = focusable[focusable.length - 1];
			if (!dialogRef.current.contains(document.activeElement)) {
				event.preventDefault();
				(event.shiftKey ? last : first).focus();
			} else if (event.shiftKey && document.activeElement === first) {
				event.preventDefault();
				last.focus();
			} else if (!event.shiftKey && document.activeElement === last) {
				event.preventDefault();
				first.focus();
			}
		};

		document.addEventListener('keydown', handleKeyDown);
		return () => {
			document.body.style.overflow = previousOverflow;
			document.removeEventListener('keydown', handleKeyDown);
			window.requestAnimationFrame(() => {
				if (opener?.isConnected) opener.focus();
				else document.querySelector<HTMLButtonElement>(`[data-rule-add-button="${rule.type}"]`)?.focus();
			});
		};
	}, [openerRef, rule.type]);

	useEffect(() => {
		closeRef.current = requestClose;
	});

	async function submit(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (titleError || descriptionError || saving) return;
		setSaving(true);
		setRequestError('');
		try {
			const success = await onSave({ ...draft, title: draft.title.trim(), description: draft.description.trim() });
			if (!success) setRequestError('Unable to save this guideline. Please try again.');
		} catch {
			setRequestError('Unable to save this guideline. Please try again.');
		} finally {
			setSaving(false);
		}
	}

	async function confirmDelete() {
		if (saving) return;
		setSaving(true);
		setRequestError('');
		try {
			const success = await onDelete(rule.id);
			if (!success) setRequestError('Unable to delete this guideline. Please try again.');
		} catch {
			setRequestError('Unable to delete this guideline. Please try again.');
		} finally {
			setSaving(false);
		}
	}

	return (
		<OwnerModalPortal>
			<div className="rule-dialog-backdrop" onMouseDown={(event) => {
				if (event.target === event.currentTarget) requestClose();
			}}>
				<div
					ref={dialogRef}
					className="ui-modal rule-manager-dialog rounded-[24px]"
					role={isDeleting ? 'alertdialog' : 'dialog'}
					aria-modal="true"
					aria-labelledby="rule-dialog-title"
					aria-describedby={isDeleting ? 'rule-delete-warning' : undefined}
				>
					<div className="rule-dialog-handle rounded-full" aria-hidden="true" />
					<header className="rule-dialog-header">
						<div>
							<h2 id="rule-dialog-title" className="ui-modal-title">{dialogTitle}</h2>
							{isEditing && <p className="rule-dialog-subtitle">Update the title and description shown to guests.</p>}
						</div>
					</header>

					<span className={`rule-dialog-pill rounded-full ${rule.type === 'do' ? 'rules-count-success' : 'rules-count-danger'}`}>{listName}</span>

					{isDeleting ? (
						<>
							<div className="rule-dialog-preview">
								<h3>{rule.title}</h3>
								<p>{rule.description}</p>
							</div>
							<p id="rule-delete-warning" className="rule-dialog-warning">
								This removes it from the {listName} list for good. This cannot be undone.
							</p>
							{requestError && <p className="rule-dialog-error" role="alert">{requestError}</p>}
							<footer className="rule-dialog-footer">
								<button type="button" className="rule-dialog-danger-action rule-dialog-action" onClick={() => void confirmDelete()} disabled={saving}>
									{saving ? 'Deleting…' : 'Delete guideline'}
								</button>
								<button type="button" className="rule-dialog-cancel rule-dialog-action" onClick={requestClose} disabled={saving} ref={setCancelRef}>
									Cancel
								</button>
							</footer>
						</>
					) : (
						<form className="rule-dialog-form" onSubmit={(event) => void submit(event)} noValidate>
							<div className="rule-dialog-field">
								<div className="rule-dialog-label-row">
									<label htmlFor="rule-title" className="ui-label">Title</label>
									<span className="rule-dialog-required">Required</span>
								</div>
								<input
									ref={setTitleRef}
									id="rule-title"
									className="ui-field rule-dialog-input"
									value={draft.title}
									onChange={(event) => setDraft({ ...draft, title: event.target.value })}
									aria-invalid={Boolean(titleError)}
									aria-describedby={titleError ? 'rule-title-error' : undefined}
								/>
								{titleError && <p id="rule-title-error" className="rule-dialog-error">{titleError}</p>}
							</div>
							<div className="rule-dialog-field">
								<div className="rule-dialog-label-row">
									<label htmlFor="rule-description" className="ui-label">Description</label>
									<span className="rule-dialog-required">Required</span>
								</div>
								<textarea
									id="rule-description"
									className="ui-field rule-dialog-textarea"
									rows={4}
									value={draft.description}
									onChange={(event) => setDraft({ ...draft, description: event.target.value })}
									aria-invalid={Boolean(descriptionError)}
									aria-describedby={descriptionError ? 'rule-description-error' : undefined}
								/>
								{descriptionError && <p id="rule-description-error" className="rule-dialog-error">{descriptionError}</p>}
							</div>
							{requestError && <p className="rule-dialog-error" role="alert">{requestError}</p>}
							<footer className="rule-dialog-footer">
								<button type="submit" className="rule-dialog-save-action rule-dialog-action" disabled={saving || Boolean(titleError || descriptionError)}>
									{saving ? 'Saving…' : isEditing ? 'Save changes' : rule.type === 'do' ? 'Add guideline' : 'Add restriction'}
								</button>
								<button type="button" className="rule-dialog-cancel rule-dialog-action" onClick={requestClose} disabled={saving}>Cancel</button>
							</footer>
						</form>
					)}
				</div>
			</div>
		</OwnerModalPortal>
	);
}
