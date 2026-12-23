// Compatibility shim: Homebase buildings must progress through the in-game construction and upgrade operations.
// Older Limbo builds auto-maxed every building at account creation and every login; that bypassed progression.
function maxOutBuildings() {
    return false;
}

async function maxOut() {
    return false;
}

module.exports = { maxOutBuildings, maxOut };
