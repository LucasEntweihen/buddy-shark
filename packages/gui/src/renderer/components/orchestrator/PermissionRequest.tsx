/**
 * PermissionRequest — componente para solicitação de permissão do usuário.
 *
 * Exibe ações que requerem aprovação explícita antes de execução.
 * Nunca executa ação destrutiva sem consentimento do usuário.
 */
import { useState } from "react";
import { cx } from "../../lib/format";
import { useT } from "../../lib/i18n";
import { type PermissionRequest } from "../../../shared/buddy-contracts";

interface PermissionRequestProps {
	request: PermissionRequest;
	onApprove: (requestId: string) => void;
	onDeny: (requestId: string) => void;
}

export function PermissionRequest({
	request,
	onApprove,
	onDeny,
}: PermissionRequestProps) {
	const t = useT();
	const [decided, setDecided] = useState(false);

	return (
		<div className={cx(
			"rounded-lg border p-4 mb-3",
			"border-[var(--omsk-warning)] bg-[var(--omsk-warning)]/10 text-[var(--omsk-text)]",
		)}>
			<div className="flex items-start gap-3">
				<div className="shrink-0">
					<span className="text-[var(--omsk-warning)]">⚠</span>
				</div>
				<div className="flex-1">
					<h4 className="font-semibold text-[var(--omsk-text)]">
						{t("permission.title")}
					</h4>
					<p className="text-sm text-[var(--omsk-text-secondary)] mt-1">
						{request.action}: {request.target}
					</p>
					<p className="text-sm text-[var(--omsk-text-secondary)] mt-2">
						{t("permission.reason", { reason: request.reason })}
					</p>
					{request.decidedBy && (
						<p className="text-xs text-[var(--omsk-dim)] mt-1">
							{t("permission.decidedBy", { by: request.decidedBy })}
						</p>
					)}
				</div>
			</div>
			{!decided && (
				<div className="mt-4 flex justify-end gap-2">
					<button
						onClick={() => {
							setDecided(true);
							onDeny(request.id);
						}}
						className="text-xs border border-transparent bg-transparent text-[var(--omsk-text-secondary)] hover:bg-[var(--omsk-muted)] rounded px-3 py-1"
					>
						{t("permission.deny")}
					</button>
					<button
						onClick={() => {
							setDecided(true);
							onApprove(request.id);
						}}
						className="text-xs border border-[var(--omsk-success)] bg-[var(--omsk-success)]/10 text-[var(--omsk-success)] hover:bg-[var(--omsk-success)]/20 rounded px-3 py-1"
					>
						{t("permission.approve")}
					</button>
				</div>
			)}
			{decided && (
				<div className="mt-4 text-xs text-[var(--omsk-success)]">
					{t("permission.decided")}
				</div>
			)}
		</div>
	);
}
