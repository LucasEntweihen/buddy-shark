import { createStore } from "zustand/vanilla";
import { createScopedStoreHook } from "./session-runtime-context";
import {
	type Participant,
	type WorkspaceRoom,
	validateParticipant,
	validateWorkspaceRoom,
} from "../../shared/buddy-contracts";

export interface RoomState {
	rooms: WorkspaceRoom[];
	participants: Participant[];
	createRoom: (input: Omit<WorkspaceRoom, "id" | "createdAt" | "updatedAt">) => WorkspaceRoom;
	addParticipant: (input: Omit<Participant, "id">) => Participant;
	removeParticipant: (participantId: string) => boolean;
	updateRoomStatus: (roomId: string, status: WorkspaceRoom["status"]) => boolean;
	listRooms: () => WorkspaceRoom[];
	reset: () => void;
}

const initialState: RoomState = {
	rooms: [],
	participants: [],
	createRoom: () => {
		throw new Error("room store not initialized");
	},
	addParticipant: () => {
		throw new Error("room store not initialized");
	},
	removeParticipant: () => {
		throw new Error("room store not initialized");
	},
	updateRoomStatus: () => false,
	listRooms: () => [],
	reset: () => {},
};

export const createRoomStore = () =>
	createStore<RoomState>()((set, get) => ({
		...initialState,
		createRoom: input => {
			const room: WorkspaceRoom = validateWorkspaceRoom({
				...input,
				id: crypto.randomUUID(),
				createdAt: new Date().toISOString(),
				updatedAt: new Date().toISOString(),
			});
			set(state => {
				if (state.rooms.some(r => r.title === room.title && r.workspaceId === room.workspaceId)) {
					return state;
				}
				return { rooms: [...state.rooms, room] };
			});
			return room;
		},
		addParticipant: input => {
			const participant: Participant = validateParticipant({
				...input,
				id: crypto.randomUUID(),
			});
			set(state => {
				if (
					state.participants.some(
						p => p.id === participant.id || p.roomId === participant.roomId && p.adapterId === participant.adapterId,
					)
				) {
					return state;
				}
				return { participants: [...state.participants, participant] };
			});
			return participant;
		},
		removeParticipant: participantId => {
			let removed = false;
			set(state => {
				const next = state.participants.filter(p => {
					if (p.id === participantId) {
						removed = true;
						return false;
					}
					return true;
				});
				return { participants: next };
			});
			return removed;
		},
		updateRoomStatus: (roomId, status) => {
			let updated = false;
			set(state => {
				const next = state.rooms.map(room => {
					if (room.id !== roomId) return room;
					if (room.status === status) return room;
					updated = true;
					return { ...room, status, updatedAt: new Date().toISOString() };
				});
				return { rooms: next };
			});
			return updated;
		},
		listRooms: () => {
			return get().rooms.slice();
		},
		reset: () => {
			set(initialState);
		},
	}));

const defaultRoomStore = createRoomStore();
export const useRoomStore = createScopedStoreHook("room", defaultRoomStore);
