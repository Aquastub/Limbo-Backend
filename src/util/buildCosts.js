// Atomic profile-resource deductions shared by homebase construction and upgrades.
const ProfileWrapper = require("./ProfileWrapper");

function total(debits) {
    const totals = new Map();
    for (const debit of debits || []) {
        const templateId = String(debit?.templateId || "");
        const quantity = Number(debit?.quantity);
        if (!templateId || !Number.isSafeInteger(quantity) || quantity <= 0) return null;
        totals.set(templateId, (totals.get(templateId) || 0) + quantity);
    }
    return totals;
}

// Check every stack before changing any of them: a failed payment never partially consumes inventory.
function charge(profile, debits) {
    const wanted = total(debits);
    if (!wanted) return null;
    const wrapper = new ProfileWrapper(profile);
    for (const [templateId, quantity] of wanted) {
        if (wrapper.getQuantity(templateId) < quantity) return null;
    }
    const changes = [];
    for (const [templateId, quantity] of wanted) {
        wrapper.removeQuantity(templateId, quantity, changes);
    }
    return changes;
}

module.exports = { total, charge };
