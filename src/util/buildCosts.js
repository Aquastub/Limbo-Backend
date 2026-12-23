// Shared material accounting for Homebase upgrades and in-mission building placement.
const ProfileWrapper = require("./ProfileWrapper");
const { getItem } = require("./gameData");

const materials = {
    wood: "Resource.WoodItemData",
    wooditemdata: "Resource.WoodItemData",
    stone: "Resource.StoneItemData",
    brick: "Resource.StoneItemData",
    brickitemdata: "Resource.StoneItemData",
    stoneitemdata: "Resource.StoneItemData",
    metal: "Resource.MetalItemData",
    metalitemdata: "Resource.MetalItemData",
};

const pieceShape = /(?:^|[._/])(wall|floor|stairs|stair|roof|cone|pyramid|ramp|edited_floor|edited_wall)(?:[._/]|$)/i;
const buildingPiece = /^itemdata\./i;
const buildingTool = /^buildingitemdata_/i;
const shapeCosts = { wall: 10, floor: 10, cone: 10, pyramid: 10, stairs: 10, roof: 10, ramp: 10 };

function pieceShapeOf(name) {
    const match = pieceShape.exec(String(name || ""));
    return match ? match[1].toLowerCase().replace(/^edited_/, "").replace(/^stair$/, "stairs") : null;
}

function isBuildingPiece(templateId) {
    const name = String(templateId || "");
    if (buildingPiece.test(name)) return Boolean(pieceShapeOf(name));
    return Boolean(pieceShapeOf(name)) && !buildingTool.test(name);
}

function isBuildingTool(templateId) {
    return buildingTool.test(String(templateId || ""));
}

function materialOf(pieceName) {
    const name = String(pieceName || "").toLowerCase();
    if (/stone|brick/.test(name)) return "stone";
    if (/metal/.test(name)) return "metal";
    return "wood";
}

function parsePieceCost(value) {
    const [name, quantityText] = String(value || "").split(":");
    const templateId = materials[String(name || "").toLowerCase().replace(/^resource\./, "")];
    const quantity = Math.floor(Number(quantityText));
    return templateId && Number.isSafeInteger(quantity) && quantity > 0 ? { templateId, quantity } : null;
}

// Each OT6.5 building piece costs 10 units. Prefer a readable cost sent by the game server,
// but never treat a recognised wall/floor/stair/roof as free just because its cost field is absent.
function parseCosts(entries) {
    const debits = [];
    const unpriced = [];
    for (const entry of Array.isArray(entries) ? entries : []) {
        const piece = typeof entry === "string" ? entry : entry && (entry.templateId || entry.itemName || entry.name || entry.item);
        if (!piece) continue;

        if (typeof entry === "string" && entry.includes(":")) {
            const [head, amountText] = entry.split(":");
            const amount = Math.round(Number(amountText));
            if (pieceShapeOf(head)) {
                const face = isBuildingPiece(head) ? head : head + "_" + pieceShapeOf(head);
                const templateId = materials[materialOf(face)];
                if (templateId && Number.isSafeInteger(amount) && amount > 0) debits.push({ templateId, quantity: amount });
                else unpriced.push(piece);
            } else {
                const cost = parsePieceCost(entry);
                if (cost) debits.push(cost);
                else unpriced.push(piece);
            }
            continue;
        }

        if (!isBuildingPiece(piece) && !isBuildingTool(piece)) continue;
        const raw = entry && typeof entry === "object" ? entry.cost || entry.costs || entry.resources || entry.materials : null;
        const list = Array.isArray(raw) ? raw
            : raw && typeof raw === "object" ? Object.entries(raw).map(([name, quantity]) => ({ name, quantity }))
            : typeof raw === "string" ? raw.split(/[,;]/).map((part) => {
                const [name, quantity] = part.split(":");
                return { name, quantity };
            }) : [];
        let added = false;
        for (const { name, quantity } of list) {
            const templateId = materials[String(name || "").toLowerCase().replace(/^resource\./, "")];
            const amount = Math.round(Number(quantity));
            if (!templateId || !Number.isSafeInteger(amount) || amount <= 0) continue;
            debits.push({ templateId, quantity: amount });
            added = true;
        }
        if (!added) {
            const shape = pieceShapeOf(piece);
            const amount = shape && shapeCosts[shape];
            const templateId = materials[materialOf(piece)];
            if (amount && templateId) debits.push({ templateId, quantity: amount });
            else unpriced.push(piece);
        }
    }
    return { debits, unpriced };
}

function total(debits) {
    const byTemplate = new Map();
    for (const debit of debits || []) {
        const templateId = String(debit?.templateId || "");
        const quantity = Number(debit?.quantity);
        if (!templateId || !Number.isSafeInteger(quantity) || quantity <= 0) return null;
        byTemplate.set(templateId, (byTemplate.get(templateId) || 0) + quantity);
    }
    return byTemplate;
}

// Validate the entire payment first; an unaffordable build never partially consumes materials.
function charge(profile, debits) {
    const wanted = total(debits);
    if (!wanted) return null;
    const wrapper = new ProfileWrapper(profile);
    for (const [templateId, quantity] of wanted) {
        if (wrapper.getQuantity(templateId) < quantity) return null;
    }
    const changes = [];
    for (const [templateId, quantity] of wanted) wrapper.removeQuantity(templateId, quantity, changes);
    return changes;
}

// Reconcile the account's stock with an authoritative end-of-zone count. This avoids double-charging
// a piece when the server has already debited it at placement time.
function syncZoneStock(profile, zoneResources) {
    if (!Array.isArray(zoneResources)) return;
    const wrapper = new ProfileWrapper(profile);
    const seen = new Set();
    for (const entry of zoneResources) {
        const templateId = materials[String(entry?.name || "").toLowerCase().replace(/^resource\./, "")];
        if (!templateId || seen.has(templateId)) continue;
        const left = Math.round(Number(entry.quantity));
        if (!Number.isSafeInteger(left) || left < 0) continue;
        seen.add(templateId);
        const found = Object.entries(profile.items).filter(([, item]) => item.templateId.toLowerCase() === templateId.toLowerCase());
        const first = found[0];
        if (!first) {
            if (left > 0) wrapper.addQuantity(getItem(templateId)?.templateId || templateId, left);
            continue;
        }
        first[1].quantity = left;
        profile.markModified("items." + first[0] + ".quantity");
        for (const [extra] of found.slice(1)) {
            delete profile.items[extra];
            profile.markModified("items." + extra);
        }
    }
}

module.exports = { materials, pieceShapeOf, isBuildingPiece, isBuildingTool, parsePieceCost, parseCosts, total, charge, syncZoneStock };
