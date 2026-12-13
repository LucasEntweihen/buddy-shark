/**
 * PermissionRequest — solicitação de permissão para ação destrutiva ou sensível.
 *
 * Exibe o que será alterado, quem solicitou e permite aprovar ou negar.
 * Nunca executa ação sem aprovação explícita do usuário.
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
		<div className="omsk-permission border border-[var(--omsk-warning)] rounded-lg bg-[var(--omsk-warning)]/5 p-4">
			<div className="flex items-start gap-3">
				<div className="w-8 h-8 rounded-full bg-[var(--omsk-warning)]/20 flex items-center justify-center shrink-0">
					<span className="text-[var(--omsk-warning)] text-xs font-bold">!</span>
				</div>
				<div className="flex-1">
					<h3 className="font-semibold text-[var(--omsk-text)]">
						{t("permission.title")}
					</h3>
					<p className="text-sm text-[var(--omsk-text-secondary)] mt-1">
						{request.action}: {request.target}
					</p>
					<p className="text-sm text-[var(--omsk-text-secondary)] mt-2">
						{t("permission.reason", { reason: request.reason })}
					</p>
					{request.requestedBy && (
						<p className="text-xs text-[var(--omsk-dim)] mt-1">
							{t("permission.requestedBy", { by: request.requestedBy })}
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
