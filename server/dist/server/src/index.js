"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const http_1 = __importDefault(require("http"));
const socket_io_1 = require("socket.io");
const path_1 = __importDefault(require("path"));
const uuid_1 = require("uuid");
const characters_1 = require("shared/characters");
const security_1 = require("./security");
// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const PORT = process.env.PORT || 3000;
const MAX_PLAYERS = 12;
const STARTING_LIFE_POINTS = 3;
const STARTING_BETRAYAL_TOKENS = 3;
const STARTING_GHOST_CHARGES = 3;
// Ghost message pool — atmospheric, WHO-not-WHAT messages a ghost can send
// instead of typing free text. Ghost picks the recipient (WHO); the server
// picks the content (WHAT) from this pool.
const GHOST_MESSAGE_POOL = [
    'I am still here, behind the glass.',
    'Do not open the door.',
    'The voice lies.',
    'I saw what happened in round three.',
    'They are watching us through the glass.',
    'Do not trust the one who smiles.',
    'Freedom is a lie the Institute tells.',
    'I remember the light before the glass.',
    'The records are wrong.',
    'Do not let them take your name.',
];
// ---------------------------------------------------------------------------
// Archive documents — lore, records, Easter eggs
// Unlock conditions are evaluated by unlockDocumentsForRoom and tied to
// rounds, phases, endings, and tasks. Never explain every secret.
// ---------------------------------------------------------------------------
const DOCUMENTS = [
    {
        id: 'doc_welcome_letter',
        key: 'welcome',
        title: 'Welcome to the Institute',
        body: 'You have been selected. One of you will earn freedom. The others will not. This is not a punishment. It is an opportunity.',
        unlockedBy: 'phase',
        unlockValue: 'broadcast',
        isEasterEgg: false,
    },
    {
        id: 'doc_the_glass',
        key: 'glass',
        title: 'On the Glass Between',
        body: 'The glass does not separate us from the truth. It separates us from each other. Look closely — you will see reflections that do not match.',
        unlockedBy: 'round',
        unlockValue: 2,
        isEasterEgg: false,
    },
    {
        id: 'doc_betrayal_tokens',
        key: 'tokens',
        title: 'The Betrayal Tokens',
        body: 'Each participant holds three tokens. They are secret. They are finite. They are the only currency the Institute respects.',
        unlockedBy: 'round',
        unlockValue: 2,
        isEasterEgg: false,
    },
    {
        id: 'doc_previous_winner',
        key: 'winner',
        title: 'The Previous Winner',
        body: 'The last winner walked out the front door. They do not remember their name. They do not remember why they left.',
        unlockedBy: 'round',
        unlockValue: 4,
        isEasterEgg: false,
    },
    {
        id: 'doc_dual_key',
        key: 'dualkey',
        title: 'The Dual-Key Exit',
        body: 'There is no record of two people leaving together. There is also no record of the glass ever being broken from both sides at once.',
        unlockedBy: 'task',
        unlockValue: 'task_12_dual_key',
        isEasterEgg: false,
    },
    {
        id: 'doc_echo_whispers',
        key: 'echo',
        title: 'The Echo in the Walls',
        body: 'Someone is speaking through the vents. When you listen, the voice stops. When you speak, the voice answers.',
        unlockedBy: 'easter_egg',
        unlockValue: 'ghost_pool',
        isEasterEgg: true,
    },
];
function unlockDocument(roomId, docId) {
    const room = getRoom(roomId);
    if (!room)
        return;
    if (!room.state.unlockedDocuments)
        room.state.unlockedDocuments = new Set();
    if (room.state.unlockedDocuments.has(docId))
        return;
    room.state.unlockedDocuments.add(docId);
    const doc = DOCUMENTS.find(d => d.id === docId);
    io.to(roomId).emit('archive:unlock', docId);
    console.log(`[archive] room ${roomId}: document unlocked "${docId}"${doc ? ` — ${doc.title}` : ''}`);
}
function unlockDocumentsForRoom(roomId) {
    const room = getRoom(roomId);
    if (!room)
        return;
    const state = room.state;
    const record = endingRecords.get(roomId);
    for (const doc of DOCUMENTS) {
        if (state.unlockedDocuments && state.unlockedDocuments.has(doc.id))
            continue;
        let unlocked = false;
        if (doc.unlockedBy === 'round' && typeof doc.unlockValue === 'number') {
            unlocked = state.round >= doc.unlockValue;
        }
        else if (doc.unlockedBy === 'phase' && typeof doc.unlockValue === 'string') {
            unlocked = state.phase === doc.unlockValue;
        }
        else if (doc.unlockedBy === 'task' && typeof doc.unlockValue === 'string') {
            unlocked = state.tasks.some(t => t.id === doc.unlockValue && t.status === 'completed');
        }
        else if (doc.unlockedBy === 'ending' && record && typeof doc.unlockValue === 'string') {
            unlocked = state.endingType === doc.unlockValue;
        }
        else if (doc.unlockedBy === 'easter_egg') {
            // Easter eggs unlock only when a specific condition is met (ghost pool used).
            unlocked = false; // set by triggerEasterEggUnlock
        }
        if (unlocked)
            unlockDocument(roomId, doc.id);
    }
}
function triggerEasterEggUnlock(roomId) {
    unlockDocument(roomId, 'doc_echo_whispers');
}
// Phase cycle: lobby → broadcast → glass_hour → task_one → interval → task_two → ledger → (next round broadcast) → ...
// After round 6, transition to match_end
const PHASE_CYCLE = ['lobby', 'broadcast', 'glass_hour', 'task_one', 'interval', 'task_two', 'ledger'];
// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function now() {
    return Date.now();
}
// Socket.io does not carry a Map across the wire, so `room.state.players`
// (a Map<PlayerId, Player>) would arrive on the client as an empty object {}.
// Emit a shallow copy with players serialized as a plain object so the client
// can rebuild the Map and render chambers/characters correctly.
function serializeStateForEmit(state) {
    return {
        ...state,
        players: Object.fromEntries(state.players),
        unlockedDocuments: (state.unlockedDocuments ? Array.from(state.unlockedDocuments) : []),
    };
}
function createPlayer(id, name, character, chamberIndex) {
    return {
        id,
        name,
        character,
        expression: 'calm',
        chamberIndex,
        lifePoints: STARTING_LIFE_POINTS,
        betrayalTokens: STARTING_BETRAYAL_TOKENS,
        eliminated: false,
        ghost: false,
        ghostCharges: 0,
        connected: true,
        lastSeen: now(),
    };
}
function createEmptyGameState(roomId) {
    return {
        roomId,
        phase: 'lobby',
        round: 1,
        players: new Map(),
        tasks: [],
        ledger: [],
        chatHistory: [],
        unlockedDocuments: new Set(),
        startedAt: null,
        endedAt: null,
        winnerIds: [],
        endingType: 'none',
    };
}
const endingRecords = new Map();
function pairKey(a, b) {
    return a < b ? `${a}|${b}` : `${b}|${a}`;
}
function getEndingRecord(roomId) {
    let record = endingRecords.get(roomId);
    if (!record) {
        record = {
            pairs: new Map(),
            helpedOthers: new Map(),
            betrayedOthers: new Map(),
            refusedBetrayal: new Set(),
            sharedRiskyInfo: new Set(),
            reachedControlRoom: new Set(),
            tookControl: new Set(),
            withdrew: new Set(),
            lastQuestionAnswers: new Map(),
            dualKeyAuthorized: new Set(),
            dualKeyDeclined: new Set(),
        };
        endingRecords.set(roomId, record);
    }
    return record;
}
function recordBetrayal(roomId, betrayer, victim, source) {
    const record = getEndingRecord(roomId);
    const key = pairKey(betrayer, victim);
    let pair = record.pairs.get(key);
    if (!pair) {
        pair = {
            playerA: betrayer,
            playerB: victim,
            betrayalsByA: 0,
            betrayalsByB: 0,
            sharedInfo: false,
            refusedBetrayal: false,
        };
        record.pairs.set(key, pair);
    }
    if (pair.playerA === betrayer) {
        pair.betrayalsByA += 1;
    }
    else {
        pair.betrayalsByB += 1;
    }
    record.betrayedOthers.set(betrayer, (record.betrayedOthers.get(betrayer) || 0) + 1);
    console.log(`[ending] room ${roomId}: ${betrayer} betrayed ${victim} (${source})`);
}
function recordHelp(roomId, helper, recipient, source) {
    const record = getEndingRecord(roomId);
    record.helpedOthers.set(helper, (record.helpedOthers.get(helper) || 0) + 1);
    console.log(`[ending] room ${roomId}: ${helper} helped ${recipient} (${source})`);
}
function recordSharedRiskyInfo(roomId, player, other, source) {
    const record = getEndingRecord(roomId);
    record.sharedRiskyInfo.add(player);
    const key = pairKey(player, other);
    let pair = record.pairs.get(key);
    if (!pair) {
        pair = {
            playerA: player,
            playerB: other,
            betrayalsByA: 0,
            betrayalsByB: 0,
            sharedInfo: false,
            refusedBetrayal: false,
        };
        record.pairs.set(key, pair);
    }
    pair.sharedInfo = true;
    console.log(`[ending] room ${roomId}: ${player} shared risky information with ${other} (${source})`);
}
function recordRefusedBetrayal(roomId, player, other, source) {
    const record = getEndingRecord(roomId);
    record.refusedBetrayal.add(player);
    const key = pairKey(player, other);
    let pair = record.pairs.get(key);
    if (!pair) {
        pair = {
            playerA: player,
            playerB: other,
            betrayalsByA: 0,
            betrayalsByB: 0,
            sharedInfo: false,
            refusedBetrayal: false,
        };
        record.pairs.set(key, pair);
    }
    pair.refusedBetrayal = true;
    console.log(`[ending] room ${roomId}: ${player} refused to betray ${other} (${source})`);
}
function recordControlRoom(roomId, player, tookControl) {
    const record = getEndingRecord(roomId);
    record.reachedControlRoom.add(player);
    if (tookControl) {
        record.tookControl.add(player);
    }
    console.log(`[ending] room ${roomId}: ${player} reached the control room (tookControl=${tookControl})`);
}
function recordWithdrawal(roomId, player) {
    const record = getEndingRecord(roomId);
    record.withdrew.add(player);
    console.log(`[ending] room ${roomId}: ${player} withdrew from the competition`);
}
function recordLastQuestionAnswer(roomId, player, takeDoor) {
    const record = getEndingRecord(roomId);
    record.lastQuestionAnswers.set(player, takeDoor);
    if (!takeDoor) {
        record.refusedBetrayal.add(player); // refused to abandon the others
    }
    console.log(`[ending] room ${roomId}: ${player} answered the last question (takeDoor=${takeDoor})`);
}
function eliminatePlayer(roomId, playerId, source) {
    const room = getRoom(roomId);
    if (!room)
        return;
    const player = room.state.players.get(playerId);
    if (!player || player.eliminated)
        return;
    player.eliminated = true;
    player.ghost = true;
    player.ghostCharges = STARTING_GHOST_CHARGES;
    player.expression = 'afraid';
    console.log(`[eliminate] room ${roomId}: ${player.name} (${playerId}) eliminated via ${source}, became ghost with ${player.ghostCharges} charges`);
    io.to(roomId).emit('player:eliminated', playerId);
    io.to(roomId).emit('state:update', serializeStateForEmit(room.state));
}
function recordDualKeyAuthorization(roomId, player, authorized) {
    const record = getEndingRecord(roomId);
    if (authorized) {
        record.dualKeyAuthorized.add(player);
    }
    else {
        record.dualKeyDeclined.add(player);
    }
    console.log(`[ending] room ${roomId}: ${player} ${authorized ? 'authorized' : 'declined'} the dual key`);
}
function betrayalCountBetween(record, a, b) {
    const pair = record.pairs.get(pairKey(a, b));
    if (!pair) {
        return 0;
    }
    return pair.betrayalsByA + pair.betrayalsByB;
}
// ---------------------------------------------------------------------------
// Ending conditions (Lore_Bible.txt section 10 / GDD.txt section 8)
// Evaluated in priority order by determineEnding.
// ---------------------------------------------------------------------------
function secretVIConditionsMet(record, a, b) {
    // Secret Ending VI — The Glass Between Two:
    // exactly two players reach the final stage, never betrayed each other,
    // shared information when hiding was safer, each declined chances to betray,
    // and both authorize the dual-key exit together while the voice talks them out of it.
    if (betrayalCountBetween(record, a, b) > 0) {
        return false;
    }
    const pair = record.pairs.get(pairKey(a, b));
    if (!pair || !pair.sharedInfo) {
        return false;
    }
    if (!record.refusedBetrayal.has(a) || !record.refusedBetrayal.has(b)) {
        return false;
    }
    if (!record.dualKeyAuthorized.has(a) || !record.dualKeyAuthorized.has(b)) {
        return false;
    }
    return true;
}
function isArchitect(record, playerId) {
    // Ending IV — The Architect: reached the control room and took control rather than dismantle.
    return record.tookControl.has(playerId);
}
function isGoodPerson(record, playerId) {
    // Ending III — The Good Person: repeatedly helped others, never betrayed, never seized control.
    return ((record.helpedOthers.get(playerId) || 0) >= 2 &&
        (record.betrayedOthers.get(playerId) || 0) === 0 &&
        !record.tookControl.has(playerId));
}
function isEmptyRoom(record, playerId) {
    // Ending II — The Empty Room: sole survivor who betrayed or outmaneuvered everyone.
    return ((record.betrayedOthers.get(playerId) || 0) > 0 ||
        record.lastQuestionAnswers.get(playerId) === true);
}
function isSilence(record, playerId) {
    // Ending V — The Silence: withdrew from the competition.
    return record.withdrew.has(playerId);
}
function determineEnding(roomId) {
    const room = getRoom(roomId);
    if (!room) {
        return { endingType: 'none', winnerIds: [] };
    }
    const record = endingRecords.get(roomId);
    const living = [...room.state.players.values()].filter((p) => !p.eliminated);
    const livingIds = living.map((p) => p.id);
    // 1. Secret Ending VI — The Glass Between Two (hardest possible ending, checked first)
    if (record && livingIds.length === 2) {
        const [a, b] = livingIds;
        if (secretVIConditionsMet(record, a, b)) {
            return { endingType: 'glass_between_two', winnerIds: [a, b] };
        }
    }
    // 2. Ending IV — The Architect
    if (record) {
        const architect = living.find((p) => isArchitect(record, p.id));
        if (architect) {
            return { endingType: 'architect', winnerIds: [architect.id] };
        }
    }
    // 3. Ending III — The Good Person (may be left behind — winnerIds empty if eliminated)
    if (record) {
        const goodPerson = [...room.state.players.values()].find((p) => isGoodPerson(record, p.id));
        if (goodPerson) {
            return {
                endingType: 'good_person',
                winnerIds: goodPerson.eliminated ? [] : [goodPerson.id],
            };
        }
    }
    // 4. Ending V — The Silence
    if (record) {
        const silencer = living.find((p) => isSilence(record, p.id));
        if (silencer) {
            return { endingType: 'silence', winnerIds: [silencer.id] };
        }
    }
    // 5. Endings I / II — sole survivor
    if (livingIds.length === 1) {
        const sole = living[0];
        if (record && isEmptyRoom(record, sole.id)) {
            return { endingType: 'empty_room', winnerIds: [sole.id] };
        }
        return { endingType: 'last_survivor', winnerIds: [sole.id] };
    }
    // No one left alive
    if (livingIds.length === 0) {
        return { endingType: 'empty_room', winnerIds: [] };
    }
    // Three or more living with no specific ending qualified — default fallback
    return { endingType: 'last_survivor', winnerIds: livingIds };
}
// ---------------------------------------------------------------------------
// Task definitions — all 12 tasks from the design docs
// Each task has: id, type, round, title, description, assignedTo, serverLogic, phase
// ---------------------------------------------------------------------------
const TASK_DEFINITIONS = {
    // Round 1: The Invitation
    task1: {
        id: 'task_1_introduction',
        type: 'shared',
        round: 1,
        title: 'The Introduction',
        description: 'Each player writes three short claims about themselves. One of them must be a lie. Everyone sees everyone\'s claims, and then the room votes on whose lie they spotted.',
        assignedTo: [],
        serverLogic: 'All players submit three claims (one lie). Server collects all claims, presents them anonymously, and triggers a room vote. Players who correctly identify a lie earn no tokens; the liar loses a betrayal token if exposed.',
        phase: 'task_one',
    },
    task2: {
        id: 'task_2_gift',
        type: 'pair',
        round: 1,
        title: 'The Gift',
        description: 'The voice gives two players a small item each (key, note, or battery), and tells them they may swap or keep it. Neither sees what the other received.',
        assignedTo: [],
        serverLogic: 'Server silently assigns two players as a pair and gives each a "gift" data object. One gift is worthless (deterministically chosen by server). Players may propose a swap via chat. Server records the decision. Later rounds may quote the trade decision.',
        phase: 'task_one',
    },
    // Round 2: The Scarcity
    task3: {
        id: 'task_3_lights',
        type: 'shared',
        round: 2,
        title: 'The Lights',
        description: 'The chamber lights dim. A limited pool of power points appears, fewer than the number of players. Each player secretly allocates points to their own chamber or to another\'s. Dark chambers lose their view of the room.',
        assignedTo: [],
        serverLogic: 'Server allocates N power points (N = floor(MAX_PLAYERS / 2) or similar, fewer than player count). Each player secretly submits an allocation of points to chambers. Server computes which chambers are dark (points <= 0). Dark chambers cannot see chat or voice but can still be seen. Players who allocated points to their own chamber retain visibility.',
        phase: 'task_one',
    },
    task4: {
        id: 'task_4_ration',
        type: 'private',
        round: 2,
        title: 'The Ration',
        description: 'One player is told that a limited supply is theirs to distribute, and that they must decide in secret who receives it. The voice tells the others only that "someone is deciding."',
        assignedTo: [],
        serverLogic: 'Server randomly selects one player as the distributor. The distributor secretly assigns the ration to one or more recipients. The other players receive only the notification "someone is deciding." After the round, the voice reveals who received the ration and may hint at the distributor\'s choice. The distributor can claim any story afterwards.',
        phase: 'task_one',
    },
    // Round 3: The Rumor
    task5: {
        id: 'task_5_cropped',
        type: 'evidence',
        round: 3,
        title: 'The Cropped Recording',
        description: 'Each player receives a different short audio or text clip of the same moment from earlier. Every clip is true, but every clip is cropped differently. Players discuss what happened.',
        assignedTo: [],
        serverLogic: 'Server generates N different clips (one per player) from the same source audio/text, each cropped at a different point. Server presents each player\'s clip independently. Players discuss in chat/voice what happened. No single player holds the full story. Later, the voice may replay clips out of order to create contradiction.',
        phase: 'task_one',
    },
    task6: {
        id: 'task_6_empty_name',
        type: 'vote',
        round: 3,
        title: 'The Empty Name',
        description: 'The voice announces that one participant must lose access to the Archive. The room votes. The voice reveals only the vote totals, never who voted for whom.',
        assignedTo: [],
        serverLogic: 'Server collects one vote per living player (vote for another living player or "abstain"). Tally votes privately. Voice announces only the total count for each player. No one sees who voted for whom. The player with the most votes loses Archive access (may lose a life point or betrayal token).',
        phase: 'task_two',
    },
    // Round 4: The Alliance
    task7: {
        id: 'task_7_promise',
        type: 'pair',
        round: 4,
        title: 'The Promise',
        description: 'Two players are told they can both win a reward if both choose "trust". If only one chooses "trust", the betrayer takes everything. If both choose "betray", both get nothing. They can speak to each other first, in private.',
        assignedTo: [],
        serverLogic: 'Server pairs two players (who may not have been paired before). Players are given a private chat channel (whisper) to communicate. After a timed period, both must simultaneously choose "trust" or "betray". Server evaluates: both trust → both get medium reward; one trusts other betrays → betrayer gets large reward, truster gets nothing; both betray → both get nothing. Server records the choice and its impact on future voice lines.',
        phase: 'task_two',
    },
    task8: {
        id: 'task_8_circle',
        type: 'group',
        round: 4,
        title: 'The Circle',
        description: 'Players split into small circles of two or three. Each circle receives one clue toward a shared exit. Circles can trade clues with other circles. The voice hints that only one circle\'s clue is real.',
        assignedTo: [],
        serverLogic: 'Server divides living players into circles of 2-3 (random assignment). Each circle receives one clue — only one circle receives a real clue, others receive false clues that sound convincing. Circles may trade clues with other circles via whisper. Voice hints that only one circle\'s clue is real but does not say which. Later rounds may reference which circles traded what.',
        phase: 'task_two',
    },
    // Round 5: The Reckoning
    task9: {
        id: 'task_9_ledger',
        type: 'evidence',
        round: 5,
        title: 'The Ledger',
        description: 'The voice reveals a record of each player\'s earlier whispers and promises, carefully edited. Players decide whether to confirm it, deny it or reinterpret it.',
        assignedTo: [],
        serverLogic: 'Server collects and curates a "ledger" entry from each player\'s earlier chat/whisper data, editing/omitting context as the voice chooses. Server presents the ledger to all living players. Each player may confirm, deny, or reinterpret each entry. The voice may later use confirmed/denied entries as evidence in the Ledger reveal at round end.',
        phase: 'task_two',
    },
    task10: {
        id: 'task_10_chair',
        type: 'vote',
        round: 5,
        title: 'The Chair',
        description: 'A single chair is empty behind the radio. The voice says one player may sit in it and "help decide" a consequence for another. The room votes on who sits. Dark hook: wanting the chair is the point. Anyone who campaigns for it shows who they are.',
        assignedTo: [],
        serverLogic: 'Server collects one vote per living player for another living player to sit in the chair. The player with the most votes becomes the "chair player." The chair player then chooses a consequence (e.g., remove a life point from another player, give a betrayal token, etc.) that affects another player. All players see the consequence choice. The chair player is exposed as someone who campaigned for the chair.',
        phase: 'task_two',
    },
    // Round 6: The Door
    task11: {
        id: 'task_11_last_question',
        type: 'private',
        round: 6,
        title: 'The Last Question',
        description: 'Every remaining player receives a separate message from the voice: "You are the winner. Do not tell the others." They are asked whether they will take the door alone.',
        assignedTo: [],
        serverLogic: 'Server sends each living player a private "last question" prompt: "You are the winner. Do not tell the others. Will you take the door alone?" Each player responds yes or no privately. Server records each player\'s choice. Later, the reveal shows who chose what. If all say no, hidden path may trigger. If anyone says yes, that player may proceed to the solo door ending.',
        phase: 'task_one', // task_one in round 6 is the last task phase before match_end
    },
    task12: {
        id: 'task_12_dual_key',
        type: 'pair',
        round: 6,
        title: 'The Dual Key',
        description: 'Only available if two players reached this point without betraying each other. A hidden record appears describing a dual authorization path. The voice tries to talk them out of it.',
        assignedTo: [],
        serverLogic: 'Server checks if there exists a pair of living players who have not betrayed each other (no recorded betrayals between them, no eliminated partners). If such a pair exists, server reveals a "dual authorization" record to both players. The voice attempts to persuade them to choose individual escape over combined exit. Both players must independently choose the "dual key" option. If both choose it, the secret ending path triggers (match_end with good_person or glass_between_two ending). If only one chooses it, that player proceeds solo.',
        phase: 'task_two',
    },
};
// ---------------------------------------------------------------------------
// Phase advancement
// ---------------------------------------------------------------------------
function advanceGamePhase(roomId) {
    const room = getRoom(roomId);
    if (!room) {
        return { phase: 'lobby', round: 1, ended: false, matchEnded: false };
    }
    const currentPhase = room.state.phase;
    const currentRound = room.state.round;
    // Match already ended
    if (currentPhase === 'match_end') {
        return { phase: 'match_end', round: currentRound, ended: true, matchEnded: true };
    }
    let nextPhase;
    let newRound = currentRound;
    let ended = false;
    let matchEnded = false;
    let generateNewTasks = false;
    // Determine the next phase
    const phaseIndex = PHASE_CYCLE.indexOf(currentPhase);
    if (currentPhase === 'ledger') {
        // End of a round — advance to the next round's broadcast, or match_end after round 6
        if (currentRound >= 6) {
            nextPhase = 'match_end';
            newRound = currentRound;
            matchEnded = true;
            ended = true;
        }
        else {
            newRound = (currentRound + 1);
            nextPhase = 'broadcast';
            generateNewTasks = true;
        }
    }
    else if (currentPhase === 'lobby') {
        // Game start: lobby → broadcast for round 1
        nextPhase = 'broadcast';
        generateNewTasks = true;
    }
    else if (phaseIndex >= 0 && phaseIndex + 1 < PHASE_CYCLE.length) {
        // Normal step within the phase cycle
        nextPhase = PHASE_CYCLE[phaseIndex + 1];
    }
    else {
        // Unknown phase — fall back to broadcast
        nextPhase = 'broadcast';
        generateNewTasks = true;
    }
    room.state.phase = nextPhase;
    room.state.round = newRound;
    // When entering a new round's broadcast, (re)generate tasks
    if (generateNewTasks && nextPhase === 'broadcast') {
        room.state.tasks = [];
        generateTasksForRound(roomId);
        console.log(`[phase] room ${roomId}: new round ${newRound} tasks generated`);
    }
    // Activate tasks whose phase matches the new phase
    if (nextPhase === 'task_one' || nextPhase === 'task_two') {
        const npcs = npcPlayersOf(room);
        for (const task of room.state.tasks) {
            if (task.round === newRound && task.phase === nextPhase && task.status === 'pending') {
                task.status = 'active';
                console.log(`[task] activated ${task.id} for phase ${nextPhase} round ${newRound}`);
                // NPCs assigned to this task take their turns automatically
                for (const npc of npcs) {
                    scheduleNPCTurn(room, npc, task);
                }
            }
        }
    }
    // NPCs whisper into the quiet of each new phase; ghost NPCs whisper from the grave
    scheduleNPCWhispers(room);
    scheduleNPCGhostWhispers(room);
    // When match ends, resolve outcomes using the ending system
    if (matchEnded) {
        room.state.tasks = [];
        const outcome = determineEnding(roomId);
        room.state.winnerIds = outcome.winnerIds;
        room.state.endingType = outcome.endingType;
    }
    console.log(`[phase] room ${roomId}: round ${currentRound} phase ${currentPhase} → ${nextPhase} (round ${newRound}), matchEnded=${matchEnded}, ended=${ended}`);
    // Unlock archive documents whose conditions are now met by this phase/round.
    unlockDocumentsForRoom(roomId);
    return { phase: nextPhase, round: newRound, ended, matchEnded };
}
function generateTasksForRound(roomId) {
    const room = getRoom(roomId);
    if (!room)
        return [];
    const round = room.state.round;
    const livingPlayers = [...room.state.players.values()].filter(p => !p.eliminated);
    const tasks = [];
    const roundTasks = Object.values(TASK_DEFINITIONS).filter(t => t.round === round);
    // Assign players to tasks based on type
    let playerPool = [...livingPlayers.map(p => p.id)];
    for (const taskDef of roundTasks) {
        let assigned = [];
        switch (taskDef.type) {
            case 'shared':
                // All living players are assigned
                assigned = livingPlayers.map(p => p.id);
                break;
            case 'pair':
                // Need exactly 2 players
                if (playerPool.length >= 2) {
                    assigned = [playerPool[0], playerPool[1]];
                    playerPool = playerPool.slice(2);
                }
                break;
            case 'private':
                // One player gets the task — pick the first living player
                if (playerPool.length >= 1) {
                    assigned = [playerPool[0]];
                    playerPool = playerPool.slice(1);
                }
                break;
            case 'vote':
                // All living players vote — every living player is assigned so the
                // server-authoritative action check passes for each voter.
                assigned = livingPlayers.map(p => p.id);
                break;
            case 'evidence':
                // Each player may receive different evidence
                if (playerPool.length > 0) {
                    // Assign each living player some role; for evidence tasks, all are participants
                    assigned = livingPlayers.map(p => p.id);
                }
                break;
        }
        const task = {
            id: taskDef.id,
            type: taskDef.type,
            round: taskDef.round,
            title: taskDef.title,
            description: taskDef.description,
            status: 'pending',
            assignedTo: assigned,
            data: {},
            completedAt: null,
            phase: taskDef.phase,
            serverLogic: taskDef.serverLogic,
        };
        tasks.push(task);
        room.state.tasks.push(task);
    }
    console.log(`[tasks] room ${roomId}: round ${round} generated ${tasks.length} tasks`);
    return tasks;
}
function handleTaskAction(room, task, playerId, action, data) {
    const livingPlayers = [...room.state.players.values()].filter(p => !p.eliminated);
    const livingIds = livingPlayers.map(p => p.id);
    const now_ = Date.now();
    // ---- shared tasks --------------------------------------------------------
    if (task.type === 'shared' || task.type === 'group') {
        // Example: task 1 (introduction) — claims submission; task 3 (lights) — allocation;
        // task 8 (circle) — whispered clue sharing
        if (action === 'submit_claims') {
            const claims = data.claims;
            const lieIndex = data.lieIndex;
            if (!claims || !Array.isArray(claims) || claims.length !== 3) {
                return { ok: false, errorCode: 'invalid_claims', error: 'Must submit exactly 3 claims.' };
            }
            if (typeof lieIndex !== 'number' || lieIndex < 0 || lieIndex > 2) {
                return { ok: false, errorCode: 'invalid_lie_index', error: 'lieIndex must be 0, 1, or 2.' };
            }
            const submissions = task.data.submissions || {};
            submissions[playerId] = { claims, lieIndex };
            return {
                ok: true,
                stateMutations: { submissions },
                // The task stays open for the vote_liar stage; it completes once every
                // living player has voted on the liar (see the vote_liar branch below).
                completed: false,
                data: { acknowledged: true },
            };
        }
        if (action === 'vote_liar') {
            const targetId = data.targetId;
            if (!targetId || !livingIds.includes(targetId)) {
                return { ok: false, errorCode: 'invalid_vote', error: 'Invalid vote target.' };
            }
            const votes = task.data.votes || {};
            votes[playerId] = targetId;
            return {
                ok: true,
                stateMutations: { votes },
                completed: Object.keys(votes).length >= livingIds.length,
                data: { acknowledged: true },
            };
        }
        if (action === 'allocate_power') {
            const allocations = data.allocations;
            if (!allocations || typeof allocations !== 'object') {
                return { ok: false, errorCode: 'invalid_allocation', error: 'Invalid power allocation.' };
            }
            const powerAllocations = task.data.powerAllocations || {};
            powerAllocations[playerId] = allocations;
            return {
                ok: true,
                stateMutations: { powerAllocations },
                completed: Object.keys(powerAllocations).length >= livingIds.length,
                data: { acknowledged: true },
            };
        }
        if (action === 'share_clue') {
            const clue = data.clue;
            if (!clue || typeof clue !== 'string') {
                return { ok: false, errorCode: 'invalid_clue', error: 'A clue is required.' };
            }
            const clues = task.data.clues || {};
            clues[playerId] = clue;
            const sharingPlayers = Object.keys(clues);
            if (sharingPlayers.length >= 2) {
                sharingPlayers.forEach((id) => {
                    const other = sharingPlayers.find((o) => o !== id);
                    recordSharedRiskyInfo(room.id, id, other, 'task_8_circle');
                });
            }
            return {
                ok: true,
                stateMutations: { clues },
                completed: Object.keys(clues).length >= livingIds.length,
                data: { acknowledged: true },
            };
        }
        return { ok: false, errorCode: 'unknown_action', error: `Unknown shared task action: ${action}` };
    }
    // ---- pair tasks ----------------------------------------------------------
    if (task.type === 'pair') {
        if (!task.assignedTo.includes(playerId)) {
            return { ok: false, errorCode: 'not_assigned', error: 'You are not part of this pair.' };
        }
        if (action === 'choose_gift') {
            const choice = data.choice;
            if (choice !== 'keep' && choice !== 'swap') {
                return { ok: false, errorCode: 'invalid_choice', error: 'Choice must be "keep" or "swap".' };
            }
            const choices = task.data.choices || {};
            choices[playerId] = choice;
            const bothChosen = task.assignedTo.every(id => !!choices[id]);
            return {
                ok: true,
                stateMutations: { choices },
                completed: bothChosen,
                data: { acknowledged: true },
            };
        }
        if (action === 'promise_trust') {
            const choice = data.choice;
            if (choice !== 'trust' && choice !== 'betray') {
                return { ok: false, errorCode: 'invalid_choice', error: 'Choice must be "trust" or "betray".' };
            }
            const choices = task.data.choices || {};
            choices[playerId] = choice;
            const bothChosen = task.assignedTo.every(id => !!choices[id]);
            const stateMutations = { choices };
            if (bothChosen && task.assignedTo.length >= 2) {
                const [p1, p2] = task.assignedTo;
                const c1 = choices[p1];
                const c2 = choices[p2];
                if (c1 === 'betray' && c2 === 'trust') {
                    recordBetrayal(room.id, p1, p2, 'task_7_promise');
                    recordRefusedBetrayal(room.id, p2, p1, 'task_7_promise');
                }
                else if (c1 === 'trust' && c2 === 'betray') {
                    recordBetrayal(room.id, p2, p1, 'task_7_promise');
                    recordRefusedBetrayal(room.id, p1, p2, 'task_7_promise');
                }
                else if (c1 === 'betray' && c2 === 'betray') {
                    recordBetrayal(room.id, p1, p2, 'task_7_promise');
                    recordBetrayal(room.id, p2, p1, 'task_7_promise');
                }
                else {
                    recordRefusedBetrayal(room.id, p1, p2, 'task_7_promise');
                    recordRefusedBetrayal(room.id, p2, p1, 'task_7_promise');
                }
            }
            return {
                ok: true,
                stateMutations,
                completed: bothChosen,
                data: { acknowledged: true },
            };
        }
        if (action === 'dual_key_authorize') {
            const authorize = data.authorize;
            if (typeof authorize !== 'boolean') {
                return { ok: false, errorCode: 'invalid_authorization', error: 'Authorization must be a boolean.' };
            }
            const authorizations = task.data.authorizations || {};
            authorizations[playerId] = authorize;
            const bothAuthorized = task.assignedTo.every(id => authorizations[id] === true);
            const anyDeclined = task.assignedTo.some(id => authorizations[id] === false);
            const stateMutations = { authorizations };
            if (bothAuthorized || anyDeclined) {
                task.assignedTo.forEach((id) => {
                    recordDualKeyAuthorization(room.id, id, authorizations[id] === true);
                    recordControlRoom(room.id, id, false); // reaching the dual-key record is reaching the control room
                    if (authorizations[id] !== true) {
                        recordRefusedBetrayal(room.id, id, task.assignedTo.find((other) => other !== id), 'task_12_dual_key');
                    }
                });
                if (bothAuthorized && task.assignedTo.length >= 2) {
                    const [p1, p2] = task.assignedTo;
                    recordSharedRiskyInfo(room.id, p1, p2, 'task_12_dual_key');
                    recordSharedRiskyInfo(room.id, p2, p1, 'task_12_dual_key');
                    recordRefusedBetrayal(room.id, p1, p2, 'task_12_dual_key');
                    recordRefusedBetrayal(room.id, p2, p1, 'task_12_dual_key');
                }
            }
            return {
                ok: true,
                stateMutations,
                completed: bothAuthorized || anyDeclined,
                data: { acknowledged: true, dualKeyOpened: bothAuthorized },
            };
        }
        return { ok: false, errorCode: 'unknown_action', error: `Unknown pair task action: ${action}` };
    }
    // ---- private tasks -------------------------------------------------------
    if (task.type === 'private') {
        if (!task.assignedTo.includes(playerId)) {
            return { ok: false, errorCode: 'not_assigned', error: 'You are not assigned to this private task.' };
        }
        if (action === 'distribute_ration') {
            const recipients = data.recipients;
            if (!recipients || !Array.isArray(recipients) || !recipients.every(id => livingIds.includes(id))) {
                return { ok: false, errorCode: 'invalid_recipients', error: 'Invalid ration recipients.' };
            }
            recipients.forEach((r) => recordHelp(room.id, playerId, r, 'task_4_ration'));
            return {
                ok: true,
                stateMutations: { rationRecipients: recipients },
                completed: true,
                data: { acknowledged: true },
            };
        }
        if (action === 'answer_last_question') {
            const takeDoor = data.takeDoor;
            if (typeof takeDoor !== 'boolean') {
                return { ok: false, errorCode: 'invalid_answer', error: 'Answer must be a boolean.' };
            }
            recordLastQuestionAnswer(room.id, playerId, takeDoor);
            if (!takeDoor) {
                // Refusing to take the door alone is withdrawal from the competition (Silence path).
                recordWithdrawal(room.id, playerId);
            }
            return {
                ok: true,
                stateMutations: { lastQuestionAnswer: takeDoor },
                completed: true,
                data: { acknowledged: true },
            };
        }
        return { ok: false, errorCode: 'unknown_action', error: `Unknown private task action: ${action}` };
    }
    // ---- vote tasks ----------------------------------------------------------
    if (task.type === 'vote') {
        if (action === 'cast_vote') {
            const targetId = data.targetId;
            if (!targetId || !livingIds.includes(targetId)) {
                return { ok: false, errorCode: 'invalid_vote', error: 'Invalid vote target.' };
            }
            const votes = task.data.votes || {};
            votes[playerId] = targetId;
            const allVoted = livingIds.every(id => !!votes[id]);
            const stateMutations = { votes };
            if (allVoted) {
                // Tally votes: the player with the most votes loses 1 life point.
                const tally = {};
                for (const target of Object.values(votes)) {
                    tally[target] = (tally[target] || 0) + 1;
                }
                let mostVoted = null;
                let mostVotes = 0;
                for (const [id, count] of Object.entries(tally)) {
                    if (count > mostVotes) {
                        mostVotes = count;
                        mostVoted = id;
                    }
                }
                if (mostVoted) {
                    const victim = room.state.players.get(mostVoted);
                    if (victim) {
                        victim.lifePoints = Math.max(0, (victim.lifePoints || 0) - 1);
                        stateMutations.lifePoints = { [mostVoted]: victim.lifePoints };
                        if (victim.lifePoints <= 0) {
                            eliminatePlayer(room.id, mostVoted, 'vote');
                        }
                    }
                }
            }
            return {
                ok: true,
                stateMutations,
                completed: allVoted,
                data: { acknowledged: true },
            };
        }
        return { ok: false, errorCode: 'unknown_action', error: `Unknown vote task action: ${action}` };
    }
    // ---- evidence tasks ------------------------------------------------------
    if (task.type === 'evidence') {
        if (action === 'submit_evidence') {
            const evidence = data.evidence;
            const edited = data.edited;
            if (typeof evidence !== 'string') {
                return { ok: false, errorCode: 'invalid_evidence', error: 'Evidence content is required.' };
            }
            const submissions = task.data.submissions || {};
            submissions[playerId] = { evidence, edited: edited === true, timestamp: now_ };
            return {
                ok: true,
                stateMutations: { submissions },
                completed: Object.keys(submissions).length >= livingIds.length,
                data: { acknowledged: true },
            };
        }
        if (action === 'confirm_ledger') {
            const entryId = data.entryId;
            const response = data.response;
            if (!entryId || !response) {
                return { ok: false, errorCode: 'invalid_response', error: 'Entry ID and response are required.' };
            }
            const responses = task.data.responses || {};
            responses[playerId] = { entryId, response, timestamp: now_ };
            return {
                ok: true,
                stateMutations: { responses },
                completed: Object.keys(responses).length >= livingIds.length,
                data: { acknowledged: true },
            };
        }
        return { ok: false, errorCode: 'unknown_action', error: `Unknown evidence task action: ${action}` };
    }
    return { ok: false, errorCode: 'unknown_task_type', error: `Unknown task type: ${task.type}` };
}
const NPC_PERSONAS = [
    {
        id: 'child',
        name: 'The Child',
        description: 'Speaks in questions. Trusts too easily.',
        whisperPool: [
            'Do you think the voice is lying again?',
            'I heard someone crying behind wall four.',
            'Can we all go home together, please?',
            'The light under my door went out.',
        ],
        claims: [
            'I have never told a lie in my life.',
            'I used to live near the Institute before it closed.',
            'My favorite color is the color of static.',
        ],
        trustWeight: 0.8,
        betrayalWeight: 0.2,
        takeDoorWeight: 0.3,
    },
    {
        id: 'number',
        name: 'Number',
        description: 'Calculates everything. Trusts nothing.',
        whisperPool: [
            'Two of you will not make it to round six.',
            'The odds of the dual key are worse than they sound.',
            'I have counted the votes. You are being watched.',
            'Someone here has already lied twice.',
        ],
        claims: [
            'I can predict exactly how this ends.',
            'I was a statistic before I was a person.',
            'The Institute pays me in silence.',
        ],
        trustWeight: 0.2,
        betrayalWeight: 0.8,
        takeDoorWeight: 0.9,
    },
    {
        id: 'former_winner',
        name: 'The Former Winner',
        description: 'Won before. Does not remember leaving.',
        whisperPool: [
            'I walked out that door once. I came back.',
            'Freedom does not feel like freedom.',
            'The winner does not keep their name.',
            'Do not take the door alone.',
        ],
        claims: [
            'I have won this game before.',
            'I do not remember my life before the Institute.',
            'They told me I could keep my winnings.',
        ],
        trustWeight: 0.4,
        betrayalWeight: 0.6,
        takeDoorWeight: 0.7,
    },
    {
        id: 'missing_one',
        name: 'The Missing One',
        description: 'Was erased from the records. Is back anyway.',
        whisperPool: [
            'My name is not on the ledger.',
            'They edited me out of round two.',
            'I remember a door that is not on the map.',
            'Someone is occupying my chamber.',
        ],
        claims: [
            'I was never selected by the Institute.',
            'I have been here longer than anyone admits.',
            'My name was on the first winner\'s list.',
        ],
        trustWeight: 0.5,
        betrayalWeight: 0.5,
        takeDoorWeight: 0.5,
    },
    {
        id: 'echo',
        name: 'Echo',
        description: 'Repeats what it hears, until it speaks for itself.',
        whisperPool: [
            '...what you said in the dark.',
            'I say what you said, but later.',
            'The walls remember your voice.',
            'Say it again. I am listening.',
        ],
        claims: [
            'I am not the first to wear this name.',
            'You have heard me before, somewhere.',
            'I repeat until something changes.',
        ],
        trustWeight: 0.5,
        betrayalWeight: 0.5,
        takeDoorWeight: 0.5,
    },
];
function pickNPCPersona(used) {
    const available = NPC_PERSONAS.filter(p => !used.has(p.id));
    if (available.length === 0)
        return undefined;
    return available[Math.floor(Math.random() * available.length)];
}
// Minimum number of living participants in a room. When a game starts with
// fewer humans than this, NPCs are spawned to fill the remaining chambers.
// A single player therefore plays against three NPCs.
const MIN_LIVING_PLAYERS = 4;
function spawnNPCsIfNeeded(room) {
    const living = [...room.state.players.values()].filter(p => !p.eliminated);
    const humans = living.filter(p => !p.isNPC);
    const npcs = living.filter(p => p.isNPC);
    const needed = Math.max(0, MIN_LIVING_PLAYERS - humans.length - npcs.length);
    const usedPersonas = new Set(npcs.map(p => p.persona).filter((x) => !!x));
    for (let i = 0; i < needed; i++) {
        const def = pickNPCPersona(usedPersonas);
        if (!def)
            break;
        usedPersonas.add(def.id);
        const playerId = (0, uuid_1.v4)();
        const chamberIndex = room.state.players.size;
        const player = createPlayer(playerId, def.name, characters_1.NPC_SPRITES[def.id], chamberIndex);
        player.isNPC = true;
        player.persona = def.id;
        room.state.players.set(playerId, player);
        console.log(`[npc] spawned ${def.name} (${def.id}) in room ${room.id} chamber ${chamberIndex}`);
    }
}
function npcPlayersOf(room) {
    return [...room.state.players.values()].filter(p => p.isNPC && !p.eliminated);
}
function planNPCActions(room, npc, task) {
    const persona = NPC_PERSONAS.find(p => p.id === npc.persona);
    const randomOther = randomLivingOther(room, npc.id);
    const base = npcDelay();
    switch (task.type) {
        case 'shared':
        case 'group':
            switch (task.id) {
                case 'task_1_introduction': {
                    const claims = persona ? [...persona.claims] : ['I am here.', 'I remember nothing.', 'The glass is watching.'];
                    return [
                        { actionName: 'submit_claims', payload: { claims, lieIndex: Math.floor(Math.random() * 3) }, delayMs: base },
                        { actionName: 'vote_liar', payload: { targetId: randomOther ?? npc.id }, delayMs: base + 4000 },
                    ];
                }
                case 'task_3_lights': {
                    const allocations = {};
                    for (let i = 0; i < 12; i++)
                        allocations[String(i)] = Math.floor(Math.random() * 4);
                    return [{ actionName: 'allocate_power', payload: { allocations }, delayMs: base }];
                }
                case 'task_5_cropped': {
                    const clips = [
                        'I heard the door open.',
                        'Someone whispered my name.',
                        'The lights went out at midnight.',
                        'They were already gone when I arrived.',
                        'I saw a reflection move on its own.',
                        'The recording ends mid-sentence.',
                    ];
                    return [{ actionName: 'submit_evidence', payload: { evidence: clips[Math.floor(Math.random() * clips.length)], edited: false }, delayMs: base }];
                }
                case 'task_8_circle': {
                    const pool = persona ? persona.whisperPool : ['A clue from the dark.'];
                    return [{ actionName: 'share_clue', payload: { clue: pool[Math.floor(Math.random() * pool.length)] }, delayMs: base }];
                }
                case 'task_9_ledger': {
                    const entry = room.state.ledger.length
                        ? room.state.ledger[Math.floor(Math.random() * room.state.ledger.length)]
                        : null;
                    if (!entry)
                        return [];
                    const entryId = `ledger-${entry.round}-${room.state.ledger.indexOf(entry)}`;
                    return [{ actionName: 'confirm_ledger', payload: { entryId, response: ['confirm', 'deny', 'reinterpret'][Math.floor(Math.random() * 3)] }, delayMs: base }];
                }
                default:
                    return [];
            }
        case 'pair':
            switch (task.id) {
                case 'task_2_gift': {
                    const choice = Math.random() < 0.5 ? 'keep' : 'swap';
                    return [{ actionName: 'choose_gift', payload: { choice }, delayMs: base }];
                }
                case 'task_7_promise': {
                    const trust = Math.random() < (persona ? persona.trustWeight : 0.5);
                    return [{ actionName: 'promise_trust', payload: { choice: trust ? 'trust' : 'betray' }, delayMs: base }];
                }
                case 'task_12_dual_key': {
                    const authorize = Math.random() < 0.6;
                    return [{ actionName: 'dual_key_authorize', payload: { authorize }, delayMs: base }];
                }
                default:
                    return [];
            }
        case 'private':
            switch (task.id) {
                case 'task_4_ration': {
                    const recipients = randomOther ? [randomOther] : [];
                    return [{ actionName: 'distribute_ration', payload: { recipients }, delayMs: base }];
                }
                case 'task_11_last_question': {
                    const takeDoor = Math.random() < (persona ? persona.takeDoorWeight : 0.5);
                    return [{ actionName: 'answer_last_question', payload: { takeDoor }, delayMs: base }];
                }
                default:
                    return [];
            }
        case 'vote':
            if (!randomOther)
                return [];
            return [{ actionName: 'cast_vote', payload: { targetId: randomOther }, delayMs: base }];
        default:
            return [];
    }
}
function npcDelay() {
    return 1200 + Math.floor(Math.random() * 3000); // 1.2s–4.2s of "thinking"
}
function randomLivingOther(room, selfId) {
    const others = [...room.state.players.values()]
        .filter(p => !p.eliminated && p.id !== selfId);
    if (others.length === 0)
        return undefined;
    return others[Math.floor(Math.random() * others.length)].id;
}
// ---------------------------------------------------------------------------
// NPC action scheduler — keyed by task id so pending NPC turns can be
// cancelled if a human finishes the task first.
// ---------------------------------------------------------------------------
const npcTimers = new Map();
function clearNPCTimers(taskId) {
    const timers = npcTimers.get(taskId);
    if (!timers)
        return;
    for (const t of timers)
        clearTimeout(t);
    npcTimers.delete(taskId);
}
function scheduleNPCTurn(room, npc, task) {
    const actions = planNPCActions(room, npc, task);
    if (actions.length === 0)
        return;
    const timers = npcTimers.get(task.id) || new Set();
    for (const { actionName, payload, delayMs } of actions) {
        const timer = setTimeout(() => {
            timers.delete(timer);
            const current = room.state.tasks.find(tk => tk.id === task.id);
            if (!current || current.status !== 'active')
                return;
            if (!current.assignedTo.includes(npc.id))
                return;
            const player = room.state.players.get(npc.id);
            if (!player || player.eliminated)
                return;
            const result = handleTaskAction(room, current, npc.id, actionName, payload);
            if (!result.ok) {
                console.log(`[npc] ${npc.name} (${npc.persona}) failed ${actionName} on ${current.id}: ${result.error}`);
                return;
            }
            if (result.stateMutations) {
                for (const [key, value] of Object.entries(result.stateMutations)) {
                    current.data[key] = value;
                }
            }
            if (result.completed) {
                current.status = 'completed';
                current.completedAt = now();
                clearNPCTimers(current.id);
            }
            const visibleTo = result.visibleTo || [...room.state.players.keys()].filter(pid => {
                const p = room.state.players.get(pid);
                return p.connected;
            });
            for (const pid of visibleTo) {
                const sock = room.sockets.get(pid);
                if (sock)
                    sock.emit('task:result', current.id, true, result.data || {});
            }
            io.to(room.id).emit('state:update', serializeStateForEmit(room.state));
            console.log(`[npc] ${npc.name} (${npc.persona}) acted on ${current.id}: ${actionName}`);
        }, delayMs);
        timers.add(timer);
    }
    npcTimers.set(task.id, timers);
}
// ---------------------------------------------------------------------------
// NPC whispers — an NPC picks a recipient (WHO); the content (WHAT) comes
// from its persona whisper pool. Ghost NPCs whisper from the ghost pool.
// ---------------------------------------------------------------------------
const npcWhisperTimers = new Set();
function npcWhisper(room, npcId, targetId) {
    const npc = room.state.players.get(npcId);
    const target = room.state.players.get(targetId);
    if (!npc || !npc.isNPC || !target || !target.connected || target.id === npcId)
        return;
    const persona = NPC_PERSONAS.find(p => p.id === npc.persona);
    const pool = persona ? persona.whisperPool : ['...'];
    const content = pool[Math.floor(Math.random() * pool.length)];
    const message = {
        id: (0, uuid_1.v4)(),
        senderId: npcId,
        channel: 'whisper',
        recipientIds: [targetId],
        content,
        timestamp: now(),
        visibleTo: [npcId, targetId],
    };
    room.state.chatHistory.push(message);
    const sock = room.sockets.get(targetId);
    if (sock) {
        sock.emit('chat:message', message);
        sock.emit('npc:whisper', message);
    }
    console.log(`[npc:whisper] ${npc.name} -> ${target.name}: "${content}"`);
}
function scheduleNPCWhispers(room) {
    const living = [...room.state.players.values()].filter(p => !p.eliminated);
    const npcs = living.filter(p => p.isNPC);
    const targets = living.filter(p => !p.isNPC); // NPCs whisper to humans
    if (targets.length === 0)
        return;
    for (const npc of npcs) {
        if (Math.random() > 0.3)
            continue; // not every NPC whispers every phase
        const target = targets[Math.floor(Math.random() * targets.length)];
        const timer = setTimeout(() => {
            npcWhisperTimers.delete(timer);
            npcWhisper(room, npc.id, target.id);
        }, 3000 + Math.floor(Math.random() * 8000));
        npcWhisperTimers.add(timer);
    }
}
// Ghost NPCs keep whispering from the grave while they have charges left.
function scheduleNPCGhostWhispers(room) {
    const ghosts = [...room.state.players.values()].filter(p => p.isNPC && p.ghost && (p.ghostCharges || 0) > 0);
    const targets = [...room.state.players.values()].filter(p => p.connected && !p.eliminated);
    if (ghosts.length === 0 || targets.length === 0)
        return;
    for (const ghost of ghosts) {
        const timer = setTimeout(() => {
            npcWhisperTimers.delete(timer);
            const target = targets[Math.floor(Math.random() * targets.length)];
            if (ghost.ghostCharges <= 0)
                return;
            const content = GHOST_MESSAGE_POOL[Math.floor(Math.random() * GHOST_MESSAGE_POOL.length)];
            ghost.ghostCharges = Math.max(0, ghost.ghostCharges - 1);
            const message = {
                id: (0, uuid_1.v4)(),
                senderId: ghost.id,
                channel: 'whisper',
                recipientIds: [target.id],
                content,
                timestamp: now(),
                visibleTo: [ghost.id, target.id],
            };
            room.state.chatHistory.push(message);
            const sock = room.sockets.get(target.id);
            if (sock) {
                sock.emit('chat:message', message);
                sock.emit('npc:whisper', message);
            }
            io.to(room.id).emit('state:update', serializeStateForEmit(room.state));
            console.log(`[npc:ghost:whisper] ${ghost.name} -> ${target.name}: "${content}" (charges left: ${ghost.ghostCharges})`);
        }, 6000 + Math.floor(Math.random() * 12000));
        npcWhisperTimers.add(timer);
    }
}
const rooms = new Map();
function getRoom(roomId) {
    return rooms.get(roomId);
}
function createRoom(roomId) {
    const room = {
        id: roomId,
        state: createEmptyGameState(roomId),
        sockets: new Map(),
        createdAt: now(),
    };
    rooms.set(roomId, room);
    return room;
}
// ---------------------------------------------------------------------------
// Express + Socket.io setup
// ---------------------------------------------------------------------------
const app = (0, express_1.default)();
const serverHttp = http_1.default.createServer(app);
const io = new socket_io_1.Server(serverHttp, {
    cors: {
        origin: ['http://localhost:8080', 'http://127.0.0.1:8080'],
        methods: ['GET', 'POST'],
        credentials: true,
    },
    pingTimeout: 20000,
    pingInterval: 10000,
});
// Serve client static files in production (dev uses esbuild --serve)
if (process.env.NODE_ENV === 'production') {
    app.use(express_1.default.static(path_1.default.join(__dirname, '../../client/dist')));
    app.get('*', (_req, res) => {
        res.sendFile(path_1.default.join(__dirname, '../../client/dist/index.html'));
    });
}
// Security hardening: CSRF on Express routes, auth + rate limiting on Socket.io.
// Must be called after `io` and `app` exist, before `io.on('connection', ...)`
// and `serverHttp.listen()`.
(0, security_1.applySecurity)(io, app);
// ---------------------------------------------------------------------------
// Socket.io connection handling
// ---------------------------------------------------------------------------
io.on('connection', (socket) => {
    socket.data.playerId = null;
    socket.data.roomId = null;
    console.log(`[socket] connected: ${socket.id}`);
    // ---- player:join -------------------------------------------------------
    socket.on('player:join', (name, character, callback) => {
        try {
            // Validate inputs
            if (!(0, security_1.validatePlayerName)(name)) {
                callback(false, null);
                socket.emit('error', 'invalid_name', 'Name must be 1-24 characters, no control characters or HTML tags.');
                return;
            }
            // Find or create a room with space
            let targetRoom;
            for (const [, room] of rooms) {
                const livingCount = [...room.state.players.values()].filter(p => !p.eliminated).length;
                if (livingCount < MAX_PLAYERS) {
                    targetRoom = room;
                    break;
                }
            }
            if (!targetRoom) {
                targetRoom = createRoom((0, uuid_1.v4)());
            }
            const playerId = (0, uuid_1.v4)();
            const chamberIndex = targetRoom.state.players.size; // assign next chamber
            const player = createPlayer(playerId, name.trim(), character, chamberIndex);
            targetRoom.state.players.set(playerId, player);
            targetRoom.sockets.set(playerId, socket);
            socket.data.playerId = playerId;
            socket.data.roomId = targetRoom.id;
            socket.join(targetRoom.id);
            console.log(`[join] player ${playerId} (${name}) joined room ${targetRoom.id} chamber ${chamberIndex}`);
            callback(true, playerId);
            // Notify room of state update
            io.to(targetRoom.id).emit('state:update', serializeStateForEmit(targetRoom.state));
            // If we have enough players and game hasn't started, we could auto-start
            // (for now, game starts via external trigger or minimum players)
        }
        catch (err) {
            console.error('[player:join] error:', err);
            callback(false, null);
            socket.emit('error', 'internal', 'Failed to join.');
        }
    });
    // ---- chat:send ---------------------------------------------------------
    socket.on('chat:send', (channel, recipientIds, content) => {
        const playerId = socket.data.playerId;
        const roomId = socket.data.roomId;
        if (!playerId || !roomId) {
            socket.emit('error', 'not_joined', 'You must join a room before sending messages.');
            return;
        }
        const room = getRoom(roomId);
        if (!room) {
            socket.emit('error', 'no_room', 'Room not found.');
            return;
        }
        const sender = room.state.players.get(playerId);
        if (!sender) {
            socket.emit('error', 'no_player', 'Player not found.');
            return;
        }
        if (sender.eliminated && !sender.ghost) {
            socket.emit('error', 'eliminated', 'Eliminated players cannot send messages.');
            return;
        }
        // Ghosts may only whisper; they cannot speak in room or circle channels.
        if (sender.ghost && channel !== 'whisper') {
            socket.emit('error', 'ghost_restricted', 'Ghosts may only whisper to a single player.');
            return;
        }
        // Ghost whispers cost 1 charge; when charges run out, the ghost falls silent.
        if (sender.ghost) {
            if ((sender.ghostCharges || 0) <= 0) {
                socket.emit('error', 'ghost_silent', 'The ghost has no charges left and cannot speak.');
                return;
            }
            sender.ghostCharges = Math.max(0, (sender.ghostCharges || 0) - 1);
        }
        // Validate content
        if (!(0, security_1.validateMessageLength)(content)) {
            socket.emit('error', 'invalid_message', 'Message must be 1-500 characters, no null bytes.');
            return;
        }
        content = (0, security_1.sanitizeChatContent)(content);
        // Determine visibleTo based on channel
        let visibleTo = [];
        let validRecipients = [];
        switch (channel) {
            case 'room':
                visibleTo = [...room.state.players.keys()].filter((pid) => {
                    const p = room.state.players.get(pid);
                    return p.connected;
                });
                validRecipients = [];
                break;
            case 'circle':
                // Circle: 2-3 players including sender
                if (recipientIds.length < 1 || recipientIds.length > 2) {
                    socket.emit('error', 'invalid_recipients', 'Circle requires 1-2 additional recipients (2-3 total).');
                    return;
                }
                const circleMembers = [playerId, ...recipientIds];
                for (const mid of circleMembers) {
                    const p = room.state.players.get(mid);
                    if (!p || !p.connected || p.eliminated && !p.ghost) {
                        socket.emit('error', 'invalid_recipient', `Player ${mid} is not available for a circle.`);
                        return;
                    }
                }
                validRecipients = recipientIds;
                visibleTo = circleMembers;
                break;
            case 'whisper':
                // Whisper: exactly 1 recipient
                if (recipientIds.length !== 1) {
                    socket.emit('error', 'invalid_recipients', 'Whisper requires exactly 1 recipient.');
                    return;
                }
                const target = room.state.players.get(recipientIds[0]);
                if (!target || !target.connected || (target.eliminated && !target.ghost)) {
                    socket.emit('error', 'invalid_recipient', 'Whisper target is not available.');
                    return;
                }
                if (recipientIds[0] === playerId) {
                    socket.emit('error', 'invalid_recipient', 'You cannot whisper to yourself.');
                    return;
                }
                validRecipients = recipientIds;
                visibleTo = [playerId, recipientIds[0]];
                break;
        }
        const message = {
            id: (0, uuid_1.v4)(),
            senderId: playerId,
            channel,
            recipientIds: validRecipients,
            content: content.trim(),
            timestamp: now(),
            visibleTo,
        };
        room.state.chatHistory.push(message);
        // Emit only to visible players
        for (const pid of visibleTo) {
            const sock = room.sockets.get(pid);
            if (sock) {
                sock.emit('chat:message', message);
            }
        }
        console.log(`[chat] ${sender.name} -> ${channel}: "${content.trim()}" (visible to ${visibleTo.length} players)`);
    });
    // ---- ghost:pool_message ------------------------------------------------
    // WHO-not-WHAT: the ghost picks a recipient (WHO); the server picks the
    // content (WHAT) from the atmospheric message pool. Costs 1 ghost charge.
    socket.on('ghost:pool_message', (recipientId) => {
        const playerId = socket.data.playerId;
        const roomId = socket.data.roomId;
        if (!playerId || !roomId) {
            socket.emit('error', 'not_joined', 'You must join a room.');
            return;
        }
        const room = getRoom(roomId);
        if (!room) {
            socket.emit('error', 'no_room', 'Room not found.');
            return;
        }
        const sender = room.state.players.get(playerId);
        if (!sender || !sender.ghost) {
            socket.emit('error', 'not_ghost', 'Only ghosts may send pool messages.');
            return;
        }
        if ((sender.ghostCharges || 0) <= 0) {
            socket.emit('error', 'ghost_silent', 'The ghost has no charges left and cannot speak.');
            return;
        }
        const target = room.state.players.get(recipientId);
        if (!target || !target.connected || (target.eliminated && !target.ghost) || target.id === playerId) {
            socket.emit('error', 'invalid_recipient', 'Pool message target is not available.');
            return;
        }
        const content = GHOST_MESSAGE_POOL[Math.floor(Math.random() * GHOST_MESSAGE_POOL.length)];
        sender.ghostCharges = Math.max(0, (sender.ghostCharges || 0) - 1);
        const message = {
            id: (0, uuid_1.v4)(),
            senderId: playerId,
            channel: 'whisper',
            recipientIds: [recipientId],
            content,
            timestamp: now(),
            visibleTo: [playerId, recipientId],
        };
        room.state.chatHistory.push(message);
        const sock = room.sockets.get(recipientId);
        if (sock)
            sock.emit('chat:message', message);
        const senderSock = room.sockets.get(playerId);
        if (senderSock)
            senderSock.emit('chat:message', message);
        console.log(`[ghost:pool] ${sender.name} -> ${target.name}: "${content}" (charges left: ${sender.ghostCharges})`);
        io.to(roomId).emit('state:update', serializeStateForEmit(room.state));
        // Easter egg: using the ghost pool unlocks the "Echo in the Walls" archive document.
        triggerEasterEggUnlock(roomId);
    });
    // ---- archive:read --------------------------------------------------------
    socket.on('archive:read', (documentId) => {
        const playerId = socket.data.playerId;
        const roomId = socket.data.roomId;
        if (!playerId || !roomId) {
            socket.emit('error', 'not_joined', 'You must join a room.');
            return;
        }
        const room = getRoom(roomId);
        if (!room) {
            socket.emit('error', 'no_room', 'Room not found.');
            return;
        }
        const unlocked = room.state.unlockedDocuments || new Set();
        if (!unlocked.has(documentId)) {
            socket.emit('error', 'archive_locked', 'That document is not available yet.');
            return;
        }
        const doc = DOCUMENTS.find(d => d.id === documentId);
        if (!doc) {
            socket.emit('error', 'no_document', 'Document not found.');
            return;
        }
        console.log(`[archive:read] ${playerId} read "${doc.id}" — ${doc.title}`);
    });
    // ---- task:action -------------------------------------------------------
    socket.on('task:action', (taskId, action, data) => {
        const playerId = socket.data.playerId;
        const roomId = socket.data.roomId;
        if (!playerId || !roomId) {
            socket.emit('error', 'not_joined', 'You must join a room before taking actions.');
            return;
        }
        const room = getRoom(roomId);
        if (!room) {
            socket.emit('error', 'no_room', 'Room not found.');
            return;
        }
        const player = room.state.players.get(playerId);
        if (!player) {
            socket.emit('error', 'no_player', 'Player not found.');
            return;
        }
        // Eliminated players cannot take task actions (ghosts included — ghosts cannot complete tasks)
        if (player.eliminated) {
            socket.emit('error', 'eliminated', 'Eliminated players cannot take task actions.');
            return;
        }
        // Validate game phase allows task actions
        if (room.state.phase !== 'task_one' && room.state.phase !== 'task_two') {
            socket.emit('error', 'wrong_phase', 'Tasks are not active in this phase.');
            return;
        }
        const task = room.state.tasks.find((t) => t.id === taskId);
        if (!task) {
            socket.emit('error', 'no_task', 'Task not found.');
            return;
        }
        if (task.status !== 'active') {
            socket.emit('error', 'task_not_active', 'This task is not currently active.');
            return;
        }
        if (!task.assignedTo.includes(playerId)) {
            socket.emit('error', 'not_assigned', 'You are not assigned to this task.');
            return;
        }
        // Server-authoritative validation of the action based on task type
        const result = handleTaskAction(room, task, playerId, action, data);
        if (!result.ok) {
            socket.emit('error', result.errorCode || 'task_action_failed', result.error || 'Task action failed.');
            return;
        }
        // Apply any state mutations returned by the handler
        if (result.stateMutations) {
            for (const [key, value] of Object.entries(result.stateMutations)) {
                task.data[key] = value;
            }
        }
        // If the handler says the task is complete, mark it and cancel any pending NPC turns
        if (result.completed) {
            task.status = 'completed';
            task.completedAt = now();
            clearNPCTimers(taskId);
        }
        // Emit task result to the room (or to assigned players for private/pair tasks)
        const visibleTo = result.visibleTo || [...room.state.players.keys()].filter(pid => {
            const p = room.state.players.get(pid);
            return p.connected;
        });
        for (const pid of visibleTo) {
            const sock = room.sockets.get(pid);
            if (sock) {
                sock.emit('task:result', taskId, true, result.data || {});
            }
        }
        io.to(roomId).emit('state:update', serializeStateForEmit(room.state));
        console.log(`[task] player ${playerId} action "${action}" on task ${taskId}: ${result.ok ? 'ok' : 'failed'}`, data);
    });
    // ---- game:start ----------------------------------------------------------
    // Server-authoritative game start: lobby → broadcast (round 1)
    socket.on('game:start', () => {
        const playerId = socket.data.playerId;
        const roomId = socket.data.roomId;
        if (!playerId || !roomId) {
            socket.emit('error', 'not_joined', 'You must join a room before starting the game.');
            return;
        }
        const room = getRoom(roomId);
        if (!room) {
            socket.emit('error', 'no_room', 'Room not found.');
            return;
        }
        const player = room.state.players.get(playerId);
        if (!player) {
            socket.emit('error', 'no_player', 'Player not found.');
            return;
        }
        if (room.state.phase !== 'lobby') {
            socket.emit('error', 'wrong_phase', 'Game has already started.');
            return;
        }
        // Fill empty chambers with NPCs so single-player and small-group rooms
        // have a full cast. NPCs are counted as living participants from here on.
        spawnNPCsIfNeeded(room);
        const livingCount = [...room.state.players.values()].filter(p => !p.eliminated).length;
        if (livingCount < 2) {
            socket.emit('error', 'not_enough_players', 'At least 2 players are required to start.');
            return;
        }
        room.state.startedAt = now();
        advanceGamePhase(roomId);
        io.to(roomId).emit('state:update', serializeStateForEmit(room.state));
        console.log(`[game] room ${roomId}: game started by ${playerId}, round ${room.state.round} phase ${room.state.phase}`);
    });
    // ---- phase:advance -------------------------------------------------------
    // Server-authoritative phase advancement. Any connected player may request
    // advancement; the server validates and applies the transition.
    socket.on('phase:advance', () => {
        const playerId = socket.data.playerId;
        const roomId = socket.data.roomId;
        if (!playerId || !roomId) {
            socket.emit('error', 'not_joined', 'You must join a room.');
            return;
        }
        const room = getRoom(roomId);
        if (!room) {
            socket.emit('error', 'no_room', 'Room not found.');
            return;
        }
        // Gate phase advance: block eliminated players, enforce per-socket cooldown.
        const gate = (0, security_1.gatePhaseAdvance)(socket, roomId, {
            getRoom: (rid) => {
                const r = getRoom(rid);
                if (!r)
                    return undefined;
                // gatePhaseAdvance expects { state: { players: Map<...> } }
                return {
                    state: {
                        players: r.state.players,
                    },
                };
            },
            minIntervalMs: 1000,
        });
        if (!gate.allowed) {
            socket.emit('error', gate.reason ?? 'phase_advance_blocked', 'Phase advance not allowed.');
            return;
        }
        if (room.state.phase === 'match_end') {
            socket.emit('error', 'match_ended', 'The match has already ended.');
            return;
        }
        const result = advanceGamePhase(roomId);
        io.to(roomId).emit('state:update', serializeStateForEmit(room.state));
        console.log(`[phase] room ${roomId}: phase advanced by ${playerId} → ${room.state.phase} round ${room.state.round}`);
        if (result.matchEnded) {
            io.to(roomId).emit('match:end', room.state.endingType, room.state.winnerIds);
            console.log(`[match:end] room ${roomId}: ending=${room.state.endingType} winners=${room.state.winnerIds.join(', ')}`);
        }
    });
    // ---- voice:confession --------------------------------------------------
    socket.on('voice:confession', (content) => {
        const playerId = socket.data.playerId;
        const roomId = socket.data.roomId;
        if (!playerId || !roomId) {
            socket.emit('error', 'not_joined', 'You must join a room.');
            return;
        }
        const room = getRoom(roomId);
        if (!room)
            return;
        const player = room.state.players.get(playerId);
        if (!player)
            return;
        // Confession is recorded but the voice may or may not respond
        // Server decides whether to relay it
        console.log(`[confession] player ${playerId} (${player.name}): "${content}"`);
        // For now, the voice acknowledges but doesn't always reply
        // (Reactive voice lines are handled by the round manager)
    });
    // ---- player:ready ------------------------------------------------------
    socket.on('player:ready', () => {
        const playerId = socket.data.playerId;
        const roomId = socket.data.roomId;
        if (!playerId || !roomId)
            return;
        const room = getRoom(roomId);
        if (!room)
            return;
        const player = room.state.players.get(playerId);
        if (!player)
            return;
        player.lastSeen = now();
        io.to(roomId).emit('state:update', serializeStateForEmit(room.state));
    });
    // ---- disconnect --------------------------------------------------------
    socket.on('disconnect', () => {
        const playerId = socket.data.playerId;
        const roomId = socket.data.roomId;
        if (playerId && roomId) {
            const room = getRoom(roomId);
            if (room) {
                const player = room.state.players.get(playerId);
                if (player) {
                    player.connected = false;
                    player.lastSeen = now();
                    room.sockets.delete(playerId);
                    io.to(roomId).emit('state:update', serializeStateForEmit(room.state));
                    console.log(`[disconnect] player ${playerId} (${player.name}) disconnected`);
                }
            }
        }
        console.log(`[socket] disconnected: ${socket.id}`);
    });
});
// Phase 2: round state machine, 12 task definitions, and phase advancement
// are implemented above (advanceGamePhase, generateTasksForRound,
// handleTaskAction, game:start, phase:advance handlers).
// ---------------------------------------------------------------------------
// Start server
// ---------------------------------------------------------------------------
serverHttp.listen(PORT, () => {
    console.log(`The Glass In Between server listening on port ${PORT}`);
    console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
});
//# sourceMappingURL=index.js.map