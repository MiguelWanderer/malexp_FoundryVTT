const ensureActiveEffectChangesSchema = () => {
    const activeEffectModel = CONFIG.ActiveEffect?.dataModels?.base;
    if (!activeEffectModel || activeEffectModel.schema.changes) return;

    activeEffectModel.schema.changes = new foundry.data.fields.ArrayField(
        new foundry.data.fields.SchemaField({
            key: new foundry.data.fields.StringField({ initial: '' }),
            mode: new foundry.data.fields.NumberField({ initial: 0 }),
            value: new foundry.data.fields.StringField({ initial: '' }),
            priority: new foundry.data.fields.NumberField({ initial: 0 })
        }),
        { initial: [] }
    );
};

const hasTalent = (actor, name) =>
    actor?.itemTypes?.talent?.some(item => item.name === name) ?? false;

const isPilotingOrRidingTest = test => {
    const skill = test?.data?.skill ?? test?.context?.skill;
    const specialisation = String(
        test?.data?.specialisation ?? test?.context?.specialisation ?? ''
    ).toLowerCase();
    return skill === 'piloting' || (skill === 'athletics' && specialisation === 'riding');
};

const actorFromSpeaker = speaker =>
    game.scenes.get(speaker?.scene)?.tokens.get(speaker?.token)?.actor ??
    game.actors.get(speaker?.actor);

const getHtmlRoot = html => html instanceof HTMLElement ? html : html?.[0];

const resolveCorruption = value =>
    Number.isNumeric(value) ? Number(value) : game.config.impmal.corruptionValues[value];

const useAbidingResilience = async actor => {
    if (!actor?.isOwner || !hasTalent(actor, 'Abiding Resilience')) {
        ui.notifications.error('You cannot use Abiding Resilience for this character.');
        return;
    }

    const fate = Number(actor.system.fate?.value);
    const wounds = Number(actor.system.combat.wounds.value);
    if (!Number.isFinite(fate) || fate < 1) {
        ui.notifications.warn('Abiding Resilience requires a Fate Point.');
        return;
    }
    if (!Number.isFinite(wounds) || wounds <= 0) {
        ui.notifications.info('This character has no Wounds to recover.');
        return;
    }

    const confirmed = await foundry.applications.api.DialogV2.confirm({
        window: {title: 'Abiding Resilience'},
        content: '<p>Spend 1 Fate Point to recover 1d5 + Toughness Bonus Wounds?</p>'
    });
    if (!confirmed) return;

    const currentFate = Number(actor.system.fate?.value);
    const currentWounds = Number(actor.system.combat.wounds.value);
    const toughnessBonus = Number(actor.system.characteristics.tgh.bonus);
    if (!Number.isFinite(currentFate) || currentFate < 1 ||
        !Number.isFinite(currentWounds) || currentWounds <= 0 ||
        !Number.isFinite(toughnessBonus)) {
        ui.notifications.warn('Abiding Resilience cannot be used with the character’s current values.');
        return;
    }

    const roll = await new Roll(`1d5 + ${toughnessBonus}`).roll();
    const recovered = Math.max(0, Number(roll.total) || 0);
    await actor.update({
        'system.fate.value': currentFate - 1,
        'system.combat.wounds.value': Math.max(0, currentWounds - recovered)
    });

    const chatData = {
        flavor: `Abiding Resilience: recover up to ${recovered} Wounds`,
        speaker: ChatMessage.getSpeaker({actor})
    };
    ChatMessage.applyRollMode(chatData, game.settings.get('core', 'rollMode'));
    await roll.toMessage(chatData);
};

const addAbidingResilienceAction = (app, html) => {
    const root = getHtmlRoot(html);
    const actor = app.actor ?? app.document;
    if (!root || !actor?.isOwner || !hasTalent(actor, 'Abiding Resilience') ||
        root.querySelector('.malexp-abiding-resilience')) return;

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'malexp-abiding-resilience';
    button.textContent = 'Abiding Resilience: Recover Wounds';
    button.addEventListener('click', event => {
        event.preventDefault();
        event.stopPropagation();
        useAbidingResilience(actor).catch(error => {
            console.error('Abiding Resilience failed.', error);
            ui.notifications.error(`Abiding Resilience failed: ${error.message}`);
        });
    });
    (root.querySelector('.window-content') ?? root).prepend(button);
};

const useAccustomedToCrowds = async actor => {
    if (!actor?.isOwner || !hasTalent(actor, 'Accustomed to Crowds')) {
        ui.notifications.error('You cannot use Accustomed to Crowds for this character.');
        return;
    }

    const confirmed = await foundry.applications.api.DialogV2.confirm({
        window: {title: 'Accustomed to Crowds'},
        content: '<p>Make a free Awareness Test to avoid Reaction attacks while leaving an Engaged enemy?</p>'
    });
    if (!confirmed) return;

    const result = await actor.setupSkillTest(
        {key: 'awareness'},
        {appendTitle: ' - Accustomed to Crowds (free action)'}
    );
    if (result?.succeeded) {
        ui.notifications.info('Accustomed to Crowds: enemies cannot make Reaction attacks for this movement.');
    }
};

const setBloodhoundPrey = async actor => {
    if (!actor?.isOwner || !hasTalent(actor, 'Bloodhound')) {
        ui.notifications.error('You cannot use Bloodhound for this character.');
        return;
    }

    const targets = Array.from(game.user.targets ?? []);
    if (targets.length !== 1 || !targets[0].actor) {
        ui.notifications.warn('Target exactly one creature before marking Bloodhound prey.');
        return;
    }

    await actor.setFlag('malexp', 'bloodhoundTarget', targets[0].document.uuid);
    ui.notifications.info(`Bloodhound prey marked: ${targets[0].name}. Target it before Navigation (Tracking) Tests.`);
};

const clearBloodhoundPrey = async actor => {
    if (!actor?.isOwner || !hasTalent(actor, 'Bloodhound')) {
        ui.notifications.error('You cannot use Bloodhound for this character.');
        return;
    }

    const confirmed = await foundry.applications.api.DialogV2.confirm({
        window: {title: 'Bloodhound'},
        content: '<p>Clear this prey? Use this when the next mission begins.</p>'
    });
    if (!confirmed) return;

    await actor.unsetFlag('malexp', 'bloodhoundTarget');
    ui.notifications.info('Bloodhound prey cleared.');
};

const setAmbushTarget = async actor => {
    if (!actor?.isOwner || !hasTalent(actor, 'Ambush')) {
        ui.notifications.error('You cannot use Ambush for this character.');
        return;
    }

    const targets = Array.from(game.user.targets ?? []);
    if (targets.length !== 1 || !targets[0].actor) {
        ui.notifications.warn('Target exactly one surprised creature before marking it for Ambush.');
        return;
    }

    const target = targets[0].actor;
    await actor.setFlag('malexp', 'ambushTarget', target.uuid);
    ui.notifications.info(`Ambush target marked: ${target.name}.`);
};

const clearAmbushTarget = async actor => {
    if (!actor?.isOwner || !hasTalent(actor, 'Ambush')) {
        ui.notifications.error('You cannot use Ambush for this character.');
        return;
    }

    await actor.unsetFlag('malexp', 'ambushTarget');
    ui.notifications.info('Ambush target cleared.');
};

const hasDarknessCondition = actor =>
    actor?.statuses?.has?.('dark') || actor?.statuses?.has?.('poorlyLit');

const markDeferenceHidden = async actor => {
    if (!actor?.isOwner || !hasTalent(actor, 'Deference for Darkness')) {
        ui.notifications.error('You cannot use Deference for Darkness for this character.');
        return;
    }
    if (!hasDarknessCondition(actor)) {
        ui.notifications.warn('Deference for Darkness requires a Dark or Poorly Lit zone.');
        return;
    }

    await actor.setFlag('malexp', 'deferenceForDarknessHidden', true);
    ui.notifications.info('Deference for Darkness: marked as hidden for the next attack.');
};

const clearDeferenceHidden = async actor => {
    if (!actor?.isOwner || !hasTalent(actor, 'Deference for Darkness')) {
        ui.notifications.error('You cannot use Deference for Darkness for this character.');
        return;
    }

    await actor.unsetFlag('malexp', 'deferenceForDarknessHidden');
    ui.notifications.info('Deference for Darkness hidden state cleared.');
};

const addMovementTalentActions = (app, html) => {
    const root = getHtmlRoot(html);
    const actor = app.actor ?? app.document;
    if (!root || !actor?.isOwner || root.querySelector('.malexp-movement-actions')) return;

    const actions = [];
    if (hasTalent(actor, 'Accustomed to Crowds')) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = 'Accustomed to Crowds: Free Awareness Test';
        button.addEventListener('click', () => {
            useAccustomedToCrowds(actor).catch(error => {
                console.error('Accustomed to Crowds failed.', error);
                ui.notifications.error(`Accustomed to Crowds failed: ${error.message}`);
            });
        });
        actions.push(button);
    }

    if (hasTalent(actor, 'Bloodhound')) {
        const targetUuid = actor.getFlag('malexp', 'bloodhoundTarget');
        const target = targetUuid ? fromUuidSync(targetUuid) : null;
        const status = document.createElement('p');
        status.textContent = targetUuid
            ? `Current prey: ${target?.name ?? 'marked target'}. Target it before Navigation (Tracking) Tests.`
            : 'Target one creature to mark it as Bloodhound prey for this mission.';
        actions.push(status);

        const markButton = document.createElement('button');
        markButton.type = 'button';
        markButton.textContent = 'Bloodhound: Mark Targeted Creature';
        markButton.disabled = Boolean(targetUuid);
        markButton.addEventListener('click', () => {
            setBloodhoundPrey(actor).catch(error => {
                console.error('Bloodhound target selection failed.', error);
                ui.notifications.error(`Bloodhound target selection failed: ${error.message}`);
            });
        });
        actions.push(markButton);

        if (targetUuid) {
            const clearButton = document.createElement('button');
            clearButton.type = 'button';
            clearButton.textContent = 'Bloodhound: Clear Prey (New Mission)';
            clearButton.addEventListener('click', () => {
                clearBloodhoundPrey(actor).catch(error => {
                    console.error('Bloodhound target reset failed.', error);
                    ui.notifications.error(`Bloodhound target reset failed: ${error.message}`);
                });
            });
            actions.push(clearButton);
        }
    }

    if (!actions.length) return;
    const container = document.createElement('div');
    container.className = 'malexp-movement-actions';
    container.append(...actions);
    (root.querySelector('.window-content') ?? root).prepend(container);
};

const useDropTrooper = async actor => {
    if (!actor?.isOwner || !hasTalent(actor, 'Drop Trooper')) {
        ui.notifications.error('You cannot use Drop Trooper for this character.');
        return;
    }

    const confirmed = await foundry.applications.api.DialogV2.confirm({
        window: {title: 'Drop Trooper'},
        content: '<p>Reroll a Reflexes (Dodge) Test to avoid being hit while descending with a Grav Chute?</p>'
    });
    if (!confirmed) return;

    await actor.setupSkillTest(
        {key: 'reflexes', name: 'Dodge'},
        {
            appendTitle: ' - Drop Trooper (Grav Chute)',
            fields: {reroll: true}
        }
    );
};

const armMountedWarrior = async actor => {
    if (!actor?.isOwner || !hasTalent(actor, 'Mounted Warrior')) {
        ui.notifications.error('You cannot use Mounted Warrior for this character.');
        return;
    }

    await actor.setFlag('malexp', 'mountedWarriorNextAttack', true);
    ui.notifications.info('Mounted Warrior is ready for the next weapon attack from a moving vehicle or mount.');
};

const useSkilledRiderAgility = async actor => {
    if (!actor?.isOwner || !hasTalent(actor, 'Skilled Rider')) {
        ui.notifications.error('You cannot use Skilled Rider for this character.');
        return;
    }

    await actor.setFlag('malexp', 'skilledRiderAgilityTest', true);
    try {
        await actor.setupCharacteristicTest('ag', {appendTitle: ' - Skilled Rider'});
    } finally {
        await actor.unsetFlag('malexp', 'skilledRiderAgilityTest');
    }
};

const useSkilledRiderDodge = async actor => {
    if (!actor?.isOwner || !hasTalent(actor, 'Skilled Rider')) {
        ui.notifications.error('You cannot use Skilled Rider for this character.');
        return;
    }

    await actor.setFlag('malexp', 'skilledRiderDodgeTest', true);
    try {
        await actor.setupSkillTest(
            {key: 'reflexes', name: 'Dodge'},
            {appendTitle: ' - Skilled Rider'}
        );
    } finally {
        await actor.unsetFlag('malexp', 'skilledRiderDodgeTest');
    }
};

const addPilotingTalentActions = (app, html) => {
    const root = getHtmlRoot(html);
    const actor = app.actor ?? app.document;
    if (!root || !actor?.isOwner || root.querySelector('.malexp-piloting-actions')) return;

    const actions = [];
    if (hasTalent(actor, 'Drop Trooper')) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = 'Drop Trooper: Reroll Reflexes (Dodge)';
        button.addEventListener('click', () => {
            useDropTrooper(actor).catch(error => {
                console.error('Drop Trooper failed.', error);
                ui.notifications.error(`Drop Trooper failed: ${error.message}`);
            });
        });
        actions.push(button);
    }

    if (hasTalent(actor, 'Mounted Warrior')) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = 'Mounted Warrior: Prepare Next Attack';
        button.addEventListener('click', () => {
            armMountedWarrior(actor).catch(error => {
                console.error('Mounted Warrior failed.', error);
                ui.notifications.error(`Mounted Warrior failed: ${error.message}`);
            });
        });
        actions.push(button);
    }

    if (hasTalent(actor, 'Skilled Rider')) {
        const agilityButton = document.createElement('button');
        agilityButton.type = 'button';
        agilityButton.textContent = 'Skilled Rider: Agility Test (+10)';
        agilityButton.addEventListener('click', () => {
            useSkilledRiderAgility(actor).catch(error => {
                console.error('Skilled Rider Agility Test failed.', error);
                ui.notifications.error(`Skilled Rider Agility Test failed: ${error.message}`);
            });
        });
        actions.push(agilityButton);

        const dodgeButton = document.createElement('button');
        dodgeButton.type = 'button';
        dodgeButton.textContent = 'Skilled Rider: Reflexes (Dodge) Test (+10)';
        dodgeButton.addEventListener('click', () => {
            useSkilledRiderDodge(actor).catch(error => {
                console.error('Skilled Rider Dodge Test failed.', error);
                ui.notifications.error(`Skilled Rider Dodge Test failed: ${error.message}`);
            });
        });
        actions.push(dodgeButton);
    }

    if (!actions.length) return;
    const container = document.createElement('div');
    container.className = 'malexp-piloting-actions';
    container.append(...actions);
    (root.querySelector('.window-content') ?? root).prepend(container);
};

const addStealthTalentActions = (app, html) => {
    const root = getHtmlRoot(html);
    const actor = app.actor ?? app.document;
    if (!root || !actor?.isOwner || root.querySelector('.malexp-stealth-actions')) return;

    const actions = [];
    if (hasTalent(actor, 'Ambush')) {
        const targetUuid = actor.getFlag('malexp', 'ambushTarget');
        const target = targetUuid ? fromUuidSync(targetUuid) : null;
        const status = document.createElement('p');
        status.textContent = targetUuid
            ? `Ambush target: ${target?.name ?? 'marked target'}. The GM must confirm it is surprised.`
            : 'Target one surprised creature to mark it for Ambush.';
        actions.push(status);

        const markButton = document.createElement('button');
        markButton.type = 'button';
        markButton.textContent = 'Ambush: Mark Targeted Creature Surprised';
        markButton.addEventListener('click', () => {
            setAmbushTarget(actor).catch(error => {
                console.error('Ambush target selection failed.', error);
                ui.notifications.error(`Ambush target selection failed: ${error.message}`);
            });
        });
        actions.push(markButton);

        if (targetUuid) {
            const clearButton = document.createElement('button');
            clearButton.type = 'button';
            clearButton.textContent = 'Ambush: Clear Target';
            clearButton.addEventListener('click', () => {
                clearAmbushTarget(actor).catch(error => {
                    console.error('Ambush target reset failed.', error);
                    ui.notifications.error(`Ambush target reset failed: ${error.message}`);
                });
            });
            actions.push(clearButton);
        }
    }

    if (hasTalent(actor, 'Deference for Darkness')) {
        const hidden = actor.getFlag('malexp', 'deferenceForDarknessHidden');
        const status = document.createElement('p');
        status.textContent = hidden
            ? 'Deference for Darkness: hidden state is ready for the next attack.'
            : 'A successful Hide Test in a Dark or Poorly Lit zone marks you as hidden automatically.';
        actions.push(status);

        if (!hidden) {
            const markButton = document.createElement('button');
            markButton.type = 'button';
            markButton.textContent = 'Deference for Darkness: Mark Hidden';
            markButton.addEventListener('click', () => {
                markDeferenceHidden(actor).catch(error => {
                    console.error('Deference for Darkness hidden state failed.', error);
                    ui.notifications.error(`Deference for Darkness failed: ${error.message}`);
                });
            });
            actions.push(markButton);
        } else {
            const clearButton = document.createElement('button');
            clearButton.type = 'button';
            clearButton.textContent = 'Deference for Darkness: Clear Hidden State';
            clearButton.addEventListener('click', () => {
                clearDeferenceHidden(actor).catch(error => {
                    console.error('Deference for Darkness hidden state reset failed.', error);
                    ui.notifications.error(`Deference for Darkness failed: ${error.message}`);
                });
            });
            actions.push(clearButton);
        }
    }

    if (!actions.length) return;
    const container = document.createElement('div');
    container.className = 'malexp-stealth-actions';
    container.append(...actions);
    (root.querySelector('.window-content') ?? root).prepend(container);
};

const useAcceleratedRepair = async actor => {
    if (!actor?.isOwner || !hasTalent(actor, 'Accelerated Repairs')) {
        ui.notifications.error('You cannot use Accelerated Repairs for this character.');
        return;
    }

    await actor.setupSkillTest(
        {key: 'tech', name: 'Engineering'},
        {
            appendTitle: ' - Accelerated Repairs (Rush Job)',
            fields: {modifier: -30},
            acceleratedRepairsRush: true
        }
    );
};

const showCarefulRepairTime = async actor => {
    if (!actor?.isOwner || !hasTalent(actor, 'Accelerated Repairs')) {
        ui.notifications.error('You cannot use Accelerated Repairs for this character.');
        return;
    }

    await ChatMessage.create({
        content: '<p>Accelerated Repairs (Careful): repair time is the base time x 1.25. The repair task determines the base time.</p>',
        speaker: ChatMessage.getSpeaker({actor})
    });
};

const armBattlefieldTechWright = async (actor, mode, distractionCount) => {
    if (!actor?.isOwner || !hasTalent(actor, 'Battlefield Tech-Wrigth')) {
        ui.notifications.error('You cannot use Battlefield Tech-Wright for this character.');
        return;
    }
    if (!['distraction', 'poorTools'].includes(mode)) {
        ui.notifications.error('Unknown Battlefield Tech-Wright adjustment.');
        return;
    }

    if (mode === 'distraction' &&
        (!Number.isInteger(distractionCount) || distractionCount < 1)) {
        ui.notifications.warn('Enter how many Disadvantages on the next Tech Test are caused by distractions.');
        return;
    }

    await actor.setFlag('malexp', 'battlefieldTechWrightMode', {
        mode,
        distractionCount: mode === 'distraction' ? distractionCount : 0
    });
    ui.notifications.info(
        mode === 'distraction'
            ? `Battlefield Tech-Wright: the next Tech Test ignores up to ${distractionCount} Disadvantage(s) from distraction.`
            : 'Battlefield Tech-Wright: the next Tech Test gains +10 for poor tools or working conditions.'
    );
};

const clearBattlefieldTechWright = async actor => {
    if (!actor?.isOwner || !hasTalent(actor, 'Battlefield Tech-Wrigth')) {
        ui.notifications.error('You cannot use Battlefield Tech-Wright for this character.');
        return;
    }

    await actor.unsetFlag('malexp', 'battlefieldTechWrightMode');
    ui.notifications.info('Battlefield Tech-Wright adjustment cleared.');
};

const updateArmorMongerAllocation = async (actor, location, change) => {
    if (!actor?.isOwner || !hasTalent(actor, 'Armor-Monger')) {
        ui.notifications.error('You cannot use Armor-Monger for this character.');
        return;
    }

    const intelligenceBonus = Math.max(0, Number(actor.system.characteristics.int.bonus) || 0);
    const allocation = {...(actor.getFlag('malexp', 'armorMongerAllocation') ?? {})};
    const current = Math.max(0, Number(allocation[location]) || 0);
    const total = Object.values(allocation).reduce((sum, value) =>
        sum + Math.max(0, Number(value) || 0), 0);

    if (change > 0 && total >= intelligenceBonus) {
        ui.notifications.warn('All Armor-Monger Armor Points are already assigned.');
        return;
    }
    if (change < 0 && current <= 0) return;

    const next = current + change;
    if (next > 0) allocation[location] = next;
    else delete allocation[location];

    await actor.setFlag('malexp', 'armorMongerAllocation', allocation);
};

const resetArmorMongerAllocation = async actor => {
    if (!actor?.isOwner || !hasTalent(actor, 'Armor-Monger')) {
        ui.notifications.error('You cannot use Armor-Monger for this character.');
        return;
    }

    await actor.unsetFlag('malexp', 'armorMongerAllocation');
    ui.notifications.info('Armor-Monger Armor Points are unassigned.');
};

const runTelecryptographerTest = async (actor, method) => {
    if (!actor?.isOwner || !hasTalent(actor, 'Telecryptographer')) {
        ui.notifications.error('You cannot use Telecryptographer for this character.');
        return;
    }
    if (!['jam', 'intercept', 'decode'].includes(method)) {
        ui.notifications.error('Unknown Telecryptographer test.');
        return;
    }

    await actor.setupSkillTest(
        {key: 'tech', name: 'Security'},
        {
            appendTitle: ` - Telecryptographer (${method})`,
            telecryptographer: method
        }
    );
};

const encryptTelecryptographerComms = async actor => {
    if (!actor?.isOwner || !hasTalent(actor, 'Telecryptographer')) {
        ui.notifications.error('You cannot use Telecryptographer for this character.');
        return;
    }

    const intelligenceBonus = Math.max(0, Number(actor.system.characteristics.int.bonus) || 0);
    await actor.useAction('telecryptographerEncrypt');
    await actor.setFlag('malexp', 'telecryptographerEncryption', {
        intelligenceBonus,
        createdAt: Date.now()
    });

    const whisper = ChatMessage.getWhisperRecipients('GM').map(user => user.id);
    if (whisper.length) {
        await ChatMessage.create({
            content: `<p>Telecryptographer: allied communications encrypted. An intruder must score at least ${intelligenceBonus} SL to bypass the encryption.</p>`,
            speaker: ChatMessage.getSpeaker({actor}),
            whisper
        });
    }
};

const clearTelecryptographerComms = async actor => {
    if (!actor?.isOwner || !hasTalent(actor, 'Telecryptographer')) {
        ui.notifications.error('You cannot use Telecryptographer for this character.');
        return;
    }

    await actor.unsetFlag('malexp', 'telecryptographerEncryption');
    ui.notifications.info('Telecryptographer encryption cleared.');
};

const activateStaticOverload = async (actor, limb) => {
    if (!actor?.isOwner || !hasTalent(actor, 'Rite of Static Overload')) {
        ui.notifications.error('You cannot use Rite of Static Overload for this character.');
        return;
    }

    const combat = game.combat;
    if (!combat?.started || combat.combatant?.actor?.uuid !== actor.uuid) {
        ui.notifications.warn('Rite of Static Overload requires your turn in an active combat.');
        return;
    }
    if (!actor.itemTypes.augmetic.some(item => item.id === limb?.id && item.system.isEquipped)) {
        ui.notifications.warn('Choose an equipped cybernetic limb.');
        return;
    }

    const active = actor.getFlag('malexp', 'staticOverloadActive') ?? {};
    const shutdown = actor.getFlag('malexp', 'staticOverloadShutdown') ?? {};
    if (active[limb.id] || shutdown[limb.id]) {
        ui.notifications.warn(`${limb.name} is already overloaded or shut down.`);
        return;
    }

    await actor.useAction('riteOfStaticOverload');
    await actor.setupSkillTest(
        {key: 'tech', name: 'Augmetics'},
        {
            appendTitle: ` - Rite of Static Overload (${limb.name})`,
            fields: {difficulty: 'challenging'},
            riteOfStaticOverloadLimbId: limb.id,
            riteOfStaticOverloadLimbName: limb.name
        }
    );
};

const repairStaticOverload = async (actor, limbId, limbName) => {
    if (!actor?.isOwner || !hasTalent(actor, 'Rite of Static Overload')) {
        ui.notifications.error('You cannot use Rite of Static Overload for this character.');
        return;
    }

    const shutdown = actor.getFlag('malexp', 'staticOverloadShutdown') ?? {};
    if (!shutdown[limbId]) {
        ui.notifications.warn(`${limbName} is not shut down by Rite of Static Overload.`);
        return;
    }

    await actor.setupSkillTest(
        {key: 'tech', name: 'Augmetics'},
        {
            appendTitle: ` - Repair ${limbName} (Routine +20)`,
            fields: {difficulty: 'routine'},
            riteOfStaticOverloadRepairLimbId: limbId
        }
    );
};

const armWeaponTech = async (actor, weapon) => {
    if (!actor?.isOwner || !hasTalent(actor, 'Weapon-Tech')) {
        ui.notifications.error('You cannot use Weapon-Tech for this character.');
        return;
    }

    const combat = game.combat;
    if (!combat?.started || combat.combatant?.actor?.uuid !== actor.uuid) {
        ui.notifications.warn('Weapon-Tech requires your turn in an active combat.');
        return;
    }
    const usedCombatId = actor.getFlag('malexp', 'weaponTechUsedCombatId');
    if (usedCombatId === combat.id) {
        ui.notifications.warn('Weapon-Tech has already been used this encounter.');
        return;
    }

    const category = String(weapon?.system?.category ?? '').toLowerCase();
    const qualifies = ['las', 'melta', 'plasma', 'power'].includes(category) ||
        Boolean(weapon?.system?.traits?.has?.('power'));
    if (!actor.itemTypes.weapon.some(item => item.id === weapon?.id && item.system.isEquipped) ||
        !qualifies) {
        ui.notifications.warn('Choose an equipped Las, Melta, Plasma, or Power weapon.');
        return;
    }

    const intelligenceBonus = Math.max(0, Number(actor.system.characteristics.int.bonus) || 0);
    await actor.setFlag('malexp', 'weaponTechActive', {
        combatId: combat.id,
        round: combat.round,
        turn: combat.turn,
        weaponUuid: weapon.uuid,
        weaponName: weapon.name,
        intelligenceBonus
    });
    await actor.setFlag('malexp', 'weaponTechUsedCombatId', combat.id);
    ui.notifications.info(`Weapon-Tech: ${weapon.name} is enhanced until your next turn.`);
};

const addTechTalentActions = (app, html) => {
    const root = getHtmlRoot(html);
    const actor = app.actor ?? app.document;
    if (!root || !actor?.isOwner || root.querySelector('.malexp-tech-actions')) return;

    const actions = [];
    const addButton = (label, action, disabled = false) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = label;
        button.disabled = disabled;
        button.addEventListener('click', () => {
            action().catch(error => {
                console.error(`${label} failed.`, error);
                ui.notifications.error(`${label} failed: ${error.message}`);
            });
        });
        actions.push(button);
    };

    if (hasTalent(actor, 'Accelerated Repairs')) {
        addButton('Accelerated Repairs: Rush Job Engineering Test', () =>
            useAcceleratedRepair(actor));
        addButton('Accelerated Repairs: Careful Repair Time', () =>
            showCarefulRepairTime(actor));
    }

    if (hasTalent(actor, 'Battlefield Tech-Wrigth')) {
        const adjustment = actor.getFlag('malexp', 'battlefieldTechWrightMode');
        const status = document.createElement('p');
        status.textContent = adjustment
            ? `Battlefield Tech-Wright adjustment armed: ${adjustment.mode}${adjustment.mode === 'distraction' ? ` (${adjustment.distractionCount} Disadvantage(s))` : ''}.`
            : 'Choose the Tech Test context to apply this talent.';
        actions.push(status);
        const countLabel = document.createElement('label');
        countLabel.textContent = 'Disadvantages from distractions: ';
        const countInput = document.createElement('input');
        countInput.type = 'number';
        countInput.min = '1';
        countInput.step = '1';
        countInput.value = '1';
        countInput.setAttribute('aria-label', 'Disadvantages from distractions');
        countLabel.append(countInput);
        actions.push(countLabel);
        addButton('Tech-Wright: Ignore Distraction Penalties on Next Tech Test', () =>
            armBattlefieldTechWright(actor, 'distraction', Number(countInput.value)));
        addButton('Tech-Wright: +10 for Poor Tools/Conditions', () =>
            armBattlefieldTechWright(actor, 'poorTools'));
        if (adjustment) {
            addButton('Tech-Wright: Clear Armed Adjustment', () =>
                clearBattlefieldTechWright(actor));
        }
    }

    if (hasTalent(actor, 'Armor-Monger')) {
        const allocation = actor.getFlag('malexp', 'armorMongerAllocation') ?? {};
        const assigned = Object.values(allocation).reduce((sum, value) =>
            sum + Math.max(0, Number(value) || 0), 0);
        const intelligenceBonus = Math.max(0, Number(actor.system.characteristics.int.bonus) || 0);
        const status = document.createElement('p');
        status.textContent = `Armor-Monger: ${assigned}/${intelligenceBonus} Armor Points assigned. One hour of daily maintenance is manual.`;
        actions.push(status);

        const locations = actor.system.combat.hitLocations ?? {};
        const coveredLocations = Object.keys(locations).filter(location =>
            actor.itemTypes.protection.some(item =>
                item.system.locations?.list?.includes(location)));
        for (const location of coveredLocations) {
            const label = game.i18n.localize(
                locations[location].label ?? game.impmal.config.hitLocations[location] ?? location
            );
            const current = Number(allocation[location]) || 0;
            addButton(`Armor-Monger: +1 ${label}`, () =>
                updateArmorMongerAllocation(actor, location, 1),
            assigned >= intelligenceBonus);
            addButton(`Armor-Monger: -1 ${label}`, () =>
                updateArmorMongerAllocation(actor, location, -1), current <= 0);
        }
        if (assigned) {
            addButton('Armor-Monger: Unassign All Points', () =>
                resetArmorMongerAllocation(actor));
        }
    }

    if (hasTalent(actor, 'Rite of Static Overload')) {
        const active = actor.getFlag('malexp', 'staticOverloadActive') ?? {};
        const shutdown = actor.getFlag('malexp', 'staticOverloadShutdown') ?? {};
        const guidance = document.createElement('p');
        guidance.textContent = 'Only activate this on a cybernetic limb; verify eligible augmetics manually.';
        actions.push(guidance);
        for (const [limbId, state] of Object.entries(active)) {
            const status = document.createElement('p');
            status.textContent = `${state.limbName ?? 'Cybernetic limb'}: Inflict (Stunned) active until round ${state.expiresRound}.`;
            actions.push(status);
        }
        for (const [limbId, state] of Object.entries(shutdown)) {
            const status = document.createElement('p');
            status.textContent = `${state.limbName ?? 'Cybernetic limb'} is shut down; make a Routine (+20) Tech (Augmetics) Test to repair it.`;
            actions.push(status);
            addButton(`Rite of Static Overload: Repair ${state.limbName ?? 'Limb'}`, () =>
                repairStaticOverload(actor, limbId, state.limbName ?? 'Limb'));
        }
        const limbs = actor.itemTypes.augmetic.filter(item => item.system.isEquipped);
        for (const limb of limbs) {
            if (active[limb.id] || shutdown[limb.id]) continue;
            const slottedWeapons = actor.itemTypes.weapon.filter(weapon =>
                weapon.system.isSlotted?.id === limb.id);
            const linked = slottedWeapons.length
                ? ` (${slottedWeapons.map(weapon => weapon.name).join(', ')})`
                : ' (no linked weapon; unarmed limb attacks need GM adjudication)';
            addButton(`Rite of Static Overload: Activate ${limb.name}${linked}`, () =>
                activateStaticOverload(actor, limb));
        }
    }

    if (hasTalent(actor, 'Telecryptographer')) {
        addButton('Telecryptographer: Jam Enemy Vox', () =>
            runTelecryptographerTest(actor, 'jam'));
        addButton('Telecryptographer: Intercept Enemy Vox', () =>
            runTelecryptographerTest(actor, 'intercept'));
        addButton('Telecryptographer: Decode Enemy Vox', () =>
            runTelecryptographerTest(actor, 'decode'));

        const encryption = actor.getFlag('malexp', 'telecryptographerEncryption');
        if (encryption) {
            const status = document.createElement('p');
            status.textContent = `Allied communications encrypted; bypass requires at least ${encryption.intelligenceBonus} SL.`;
            actions.push(status);
            addButton('Telecryptographer: Clear Encryption', () =>
                clearTelecryptographerComms(actor));
        } else {
            addButton('Telecryptographer: Encrypt Allied Communications', () =>
                encryptTelecryptographerComms(actor));
        }
    }

    if (hasTalent(actor, 'Weapon-Tech')) {
        const active = actor.getFlag('malexp', 'weaponTechActive');
        const used = actor.getFlag('malexp', 'weaponTechUsedCombatId') === game.combat?.id;
        if (active?.combatId === game.combat?.id) {
            const status = document.createElement('p');
            status.textContent = `Weapon-Tech active on ${active.weaponName} until your next turn.`;
            actions.push(status);
        } else if (used) {
            const status = document.createElement('p');
            status.textContent = 'Weapon-Tech has been used this encounter.';
            actions.push(status);
        }

        const weapons = actor.itemTypes.weapon.filter(weapon => {
            const category = String(weapon.system.category ?? '').toLowerCase();
            return weapon.system.isEquipped &&
                (['las', 'melta', 'plasma', 'power'].includes(category) ||
                    weapon.system.traits?.has?.('power'));
        });
        for (const weapon of weapons) {
            addButton(`Weapon-Tech: Enhance ${weapon.name}`, () =>
                armWeaponTech(actor, weapon), Boolean(used || active?.combatId === game.combat?.id));
        }
    }

    if (!actions.length) return;
    const container = document.createElement('div');
    container.className = 'malexp-tech-actions';
    container.append(...actions);
    (root.querySelector('.window-content') ?? root).prepend(container);
};

const updateTechTalentCombatState = async (combat, changed) => {
    if (!game.user.isGM) return;

    const actors = Array.from(new Set([
        ...(game.actors?.contents ?? []),
        ...(combat.combatants?.contents ?? []).map(combatant => combatant.actor).filter(Boolean)
    ]));
    if (changed.active === false) {
        for (const actor of actors) {
            const weaponTech = actor.getFlag('malexp', 'weaponTechActive');
            if (weaponTech?.combatId === combat.id) {
                await actor.unsetFlag('malexp', 'weaponTechActive');
            }
            if (actor.getFlag('malexp', 'weaponTechUsedCombatId') === combat.id) {
                await actor.unsetFlag('malexp', 'weaponTechUsedCombatId');
            }

            const active = actor.getFlag('malexp', 'staticOverloadActive') ?? {};
            const shutdown = actor.getFlag('malexp', 'staticOverloadShutdown') ?? {};
            let expired = false;
            for (const [limbId, state] of Object.entries(active)) {
                if (state.combatId !== combat.id) continue;
                shutdown[limbId] = {limbName: state.limbName};
                delete active[limbId];
                expired = true;
            }
            if (expired) {
                if (Object.keys(active).length) {
                    await actor.setFlag('malexp', 'staticOverloadActive', active);
                } else {
                    await actor.unsetFlag('malexp', 'staticOverloadActive');
                }
                await actor.setFlag('malexp', 'staticOverloadShutdown', shutdown);
            }
        }
        return;
    }

    if (!('turn' in changed || 'round' in changed)) return;
    const currentActor = combat.combatant?.actor;
    for (const actor of actors) {
        const weaponTech = actor.getFlag('malexp', 'weaponTechActive');
        if (weaponTech?.combatId === combat.id && currentActor?.uuid === actor.uuid &&
            (weaponTech.round !== combat.round || weaponTech.turn !== combat.turn)) {
            await actor.unsetFlag('malexp', 'weaponTechActive');
        }

        const active = actor.getFlag('malexp', 'staticOverloadActive') ?? {};
        const shutdown = actor.getFlag('malexp', 'staticOverloadShutdown') ?? {};
        let expired = false;
        for (const [limbId, state] of Object.entries(active)) {
            if (state.combatId !== combat.id || combat.round < state.expiresRound) continue;
            shutdown[limbId] = {limbName: state.limbName};
            delete active[limbId];
            expired = true;
            ui.notifications.warn(`${actor.name}'s ${state.limbName ?? 'cybernetic limb'} has shut down. Repair it with a Routine (+20) Tech (Augmetics) Test.`);
        }
        if (expired) {
            if (Object.keys(active).length) {
                await actor.setFlag('malexp', 'staticOverloadActive', active);
            } else {
                await actor.unsetFlag('malexp', 'staticOverloadActive');
            }
            await actor.setFlag('malexp', 'staticOverloadShutdown', shutdown);
        }
    }
};

let warnedMissingGridUnits = false;
const isWithinAegisRange = actor => {
    if (!actor) return false;
    if (hasTalent(actor, 'Aegis of Contempt')) return true;

    const scene = canvas.scene;
    const units = String(scene?.grid?.units ?? '').trim().toLowerCase();
    const maxDistance = ['ft', 'foot', 'feet'].includes(units)
        ? 65
        : ['m', 'meter', 'meters', 'metre', 'metres'].includes(units)
            ? 20
            : null;
    if (!scene || !maxDistance || typeof canvas.grid?.measurePath !== 'function') {
        if (!warnedMissingGridUnits) {
            ui.notifications.warn('Aegis of Contempt requires a scene grid measured in feet or meters.');
            warnedMissingGridUnits = true;
        }
        return false;
    }

    const recipientTokens = (actor.getActiveTokens?.() ?? [])
        .filter(token => token.document.parent?.id === scene.id);
    if (!recipientTokens.length) return false;

    return canvas.tokens.placeables.some(sourceToken => {
        if (!hasTalent(sourceToken.actor, 'Aegis of Contempt')) return false;

        return recipientTokens.some(recipientToken => {
            if (sourceToken.document.disposition !== recipientToken.document.disposition) return false;
            const measured = canvas.grid.measurePath([sourceToken.center, recipientToken.center]);
            return Number.isFinite(measured?.distance) && measured.distance <= maxDistance;
        });
    });
};

const installAegisOfContemptAutomation = () => {
    const skillTest = game.impmal?.testClasses?.SkillTest;
    const prototype = skillTest?.prototype;
    if (typeof prototype?.runPostScripts !== 'function') {
        throw new Error('Aegis of Contempt automation could not find SkillTest.runPostScripts.');
    }
    if (prototype.runPostScripts.malexpAegisOfContempt) return;

    const runPostScripts = prototype.runPostScripts;
    const wrappedRunPostScripts = async function (...args) {
        const context = this.context;
        const actor = this.actor;
        const corruption = resolveCorruption(context?.corruption);
        const hasAegis = actor?.type === 'character' && Number.isFinite(corruption) && corruption > 0 &&
            !context?.aegisOfContemptApplied && isWithinAegisRange(actor);

        if (hasAegis) {
            context.corruption = Math.max(0, corruption - 1);
            context.aegisOfContemptApplied = true;
        }

        const result = await runPostScripts.apply(this, args);
        const corruptionAfterAegis = resolveCorruption(context?.corruption);
        const slAfterTest = Math.max(Number(this.result?.SL) || 0, 0);
        const orthoproxyGain = Number.isFinite(corruptionAfterAegis)
            ? Math.max(0, corruptionAfterAegis - Math.min(corruptionAfterAegis, slAfterTest))
            : 0;
        if (hasTalent(actor, 'Orthoproxy') && orthoproxyGain > 0) {
            const attempt = await foundry.applications.api.DialogV2.confirm({
                window: {title: 'Orthoproxy'},
                content: '<p>Make a Challenging (+0) Discipline Test to ignore the Corruption gained from this test?</p>'
            });
            if (attempt) {
                const disciplineTest = await actor.setupSkillTest(
                    {key: 'discipline'},
                    {
                        fields: {difficulty: 'challenging'},
                        resist: ['corruption'],
                        appendTitle: ' - Orthoproxy'
                    }
                );
                if (disciplineTest?.succeeded) context.corruption = 0;
            }
        }

        if (context.aegisOfContemptApplied && context.shieldOfContemptUsed) {
            const baseCorruption = Number.isFinite(Number(context.baseCorruption))
                ? Number(context.baseCorruption)
                : Number(actor.system.corruption.value);
            if (Number.isFinite(baseCorruption) && Number(actor.system.corruption.value) !== baseCorruption) {
                await actor.update({'system.corruption.value': baseCorruption});
            }
            if (Number.isFinite(baseCorruption)) context.baseCorruption = baseCorruption;
            return result;
        }
        if (!context.aegisOfContemptApplied ||
            hasTalent(actor, 'Shield of Contempt') || context.shieldOfContemptUsed) return result;

        const remainingCorruption = resolveCorruption(context.corruption);
        const sl = Math.max(Number(this.result?.SL) || 0, 0);
        const gained = Number.isFinite(remainingCorruption)
            ? Math.max(0, remainingCorruption - Math.min(remainingCorruption, sl))
            : 0;
        const fate = Number(actor.system.fate?.value);
        if (gained <= 0 || !Number.isFinite(fate) || fate < 1) return result;

        const spendFate = await foundry.applications.api.DialogV2.confirm({
            window: {title: 'Aegis of Contempt'},
            content: '<p>You would gain ' + gained + ' Corruption Point(s). Spend 1 Fate Point to gain none instead?</p>'
        });
        if (!spendFate) return result;

        const currentFate = Number(actor.system.fate.value);
        const baseCorruption = Number.isFinite(Number(context.baseCorruption))
            ? Number(context.baseCorruption)
            : Number(actor.system.corruption.value);
        if (!Number.isFinite(currentFate) || currentFate < 1 || !Number.isFinite(baseCorruption)) return result;
        await actor.update({
            'system.fate.value': currentFate - 1,
            'system.corruption.value': baseCorruption
        });
        context.baseCorruption = baseCorruption;
        context.shieldOfContemptUsed = true;
        context.corruption = 0;
        return result;
    };
    wrappedRunPostScripts.malexpAegisOfContempt = true;
    prototype.runPostScripts = wrappedRunPostScripts;
};

const applyBestOfBestResult = (opposed, result) => {
    if (result?.SL !== 0 || !opposed.defenderTest) return result;

    const attackerWins = isPilotingOrRidingTest(opposed.attackerTest) &&
        hasTalent(opposed.attackerTest.actor, 'Best of the Best');
    const defenderWins = isPilotingOrRidingTest(opposed.defenderTest) &&
        hasTalent(opposed.defenderTest.actor, 'Best of the Best');

    if (attackerWins && !defenderWins) {
        result.winner = 'attacker';
    } else if (defenderWins && !attackerWins) {
        result.winner = 'defender';
        delete result.damage;
    }
    return result;
};

const installBastionOpposedResult = opposedSystem => {
    const prototype = opposedSystem?.constructor?.prototype;
    if (typeof prototype?.computeResult !== 'function') {
        throw new Error('Bastion of Hatred could not find the opposed-test result handler.');
    }
    if (prototype.computeResult.malexpBastionOfHatred) return;

    const computeResult = prototype.computeResult;
    const wrappedComputeResult = function (...args) {
        const defenderTest = this.defenderTest;
        if (!defenderTest?.context?.bastionDenyTheWitch) {
            return applyBestOfBestResult(this, computeResult.apply(this, args));
        }

        const successfulAttempt = defenderTest.succeeded;
        if (!successfulAttempt) {
            const sl = defenderTest.result.SL;
            let result;
            defenderTest.result.SL = 0;
            try {
                result = computeResult.apply(this, args);
            } finally {
                defenderTest.result.SL = sl;
            }
            if (result.SL === 0) {
                result.winner = this.attackerTest.succeeded ? 'attacker' : 'defender';
                if (result.winner === 'defender') delete result.damage;
            }
            return applyBestOfBestResult(this, result);
        }

        const result = computeResult.apply(this, args);
        if (result.SL < 1) {
            result.winner = 'defender';
            delete result.damage;
        }
        return applyBestOfBestResult(this, result);
    };
    wrappedComputeResult.malexpBastionOfHatred = true;
    prototype.computeResult = wrappedComputeResult;
};

const useBastionOfHatred = async (messageId, tokenUuid) => {
    const message = game.messages.get(messageId);
    const token = fromUuidSync(tokenUuid);
    const actor = token?.actor;
    if (!message || !actor?.isOwner || !hasTalent(actor, 'Bastion of Hatred')) {
        ui.notifications.error('You cannot use Bastion of Hatred for this target.');
        return;
    }

    const combat = game.combat;
    if (!combat?.started) {
        ui.notifications.warn('Bastion of Hatred can only be tracked during an active combat.');
        return;
    }

    const opposedMessage = game.messages.contents.find(candidate =>
        candidate.type === 'opposed' &&
        candidate.system.attackerMessageId === message.id &&
        candidate.system.targetTokenUuid === token.uuid
    );
    if (!opposedMessage) {
        ui.notifications.error('No opposed test was found for this psychic power target.');
        return;
    }

    const difficulty = message.system.test?.data?.difficulty;
    if (!difficulty) {
        ui.notifications.error('The psychic power test has no difficulty to copy for Deny the Witch.');
        return;
    }

    installBastionOpposedResult(opposedMessage.system);

    const roundKey = `${combat.id}:${combat.round}`;
    if (actor.getFlag('malexp', 'bastionOfHatredRound') === roundKey) {
        ui.notifications.warn('Bastion of Hatred has already been used this round.');
        return;
    }

    await actor.setFlag('impmal', 'opposed', opposedMessage.id);
    await actor.setFlag('malexp', 'bastionOfHatredRound', roundKey);
    await actor.setupSkillTest(
        {key: 'discipline'},
        {
            fields: {difficulty},
            resist: ['psychic'],
            bastionDenyTheWitch: true,
            appendTitle: ' - Deny the Witch'
        }
    );
};

const addBastionOfHatredActions = (message, html) => {
    const root = html instanceof HTMLElement ? html : html?.[0];
    if (!root || message.system?.class !== 'PowerTest' || root.querySelector('.malexp-bastion-actions')) return;

    const targets = message.system.context?.targetSpeakers ?? [];
    const actionButtons = [];
    for (const speaker of targets) {
        const token = game.scenes.get(speaker.scene)?.tokens.get(speaker.token);
        const actor = token?.actor;
        if (!actor?.isOwner || !hasTalent(actor, 'Bastion of Hatred')) continue;

        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = `Deny the Witch - ${actor.name}`;
        button.addEventListener('click', () => useBastionOfHatred(message.id, token.uuid));
        actionButtons.push(button);
    }
    if (!actionButtons.length) return;

    const container = document.createElement('div');
    container.className = 'malexp-bastion-actions';
    for (const button of actionButtons) container.append(button);
    (root.querySelector('.message-content') ?? root).append(container);
};

const addSilenceTheWitchActions = (message, html) => {
    const root = getHtmlRoot(html);
    const context = message.system?.context;
    const item = context?.itemUsed ? fromUuidSync(context.itemUsed) : null;
    if (!root || !context || root.querySelector('.malexp-silence-witch-actions') ||
        (message.system?.class !== 'PowerTest' && item?.type !== 'ritual')) return;

    const casterSpeaker = context.speaker;
    const casterToken = game.scenes.get(casterSpeaker?.scene)?.tokens.get(casterSpeaker?.token);
    if (!casterSpeaker || !casterToken) return;

    const actions = [];
    for (const speaker of context.targetSpeakers ?? []) {
        const token = game.scenes.get(speaker.scene)?.tokens.get(speaker.token);
        const actor = token?.actor;
        if (!actor?.isOwner || !hasTalent(actor, 'Silence the Witch') ||
            token.document.disposition === casterToken.document.disposition) continue;

        const weapons = actor.itemTypes.weapon.filter(weapon =>
            weapon.system.equipped?.value && (weapon.system.isMelee || weapon.system.isRanged)
        );
        for (const weapon of weapons) {
            const button = document.createElement('button');
            button.type = 'button';
            button.textContent = `Silence the Witch - ${actor.name}: ${weapon.name}`;
            button.addEventListener('click', () => {
                actor.setupWeaponTest(weapon.id, {
                    targetSpeakers: [casterSpeaker],
                    fields: {hitLocation: 'roll'},
                    appendTitle: ' - Silence the Witch'
                }).catch(error => {
                    console.error('Silence the Witch attack failed.', error);
                    ui.notifications.error(`Silence the Witch attack failed: ${error.message}`);
                });
            });
            actions.push(button);
        }
    }
    if (!actions.length) return;

    const container = document.createElement('div');
    container.className = 'malexp-silence-witch-actions';
    const note = document.createElement('p');
    note.textContent = 'Confirm weapon range before rolling. Cancel the power if its user becomes Unconscious, Ablaze, Stunned, or Dies.';
    container.append(note, ...actions);
    (root.querySelector('.message-content') ?? root).append(container);
};

const addOrthoproxyActions = (message, html) => {
    const root = getHtmlRoot(html);
    const context = message.system?.context;
    const item = context?.itemUsed ? fromUuidSync(context.itemUsed) : null;
    if (!root || !context || root.querySelector('.malexp-orthoproxy-actions') ||
        (message.system?.class !== 'PowerTest' && item?.type !== 'ritual')) return;

    const actions = [];
    for (const speaker of context.targetSpeakers ?? []) {
        const token = game.scenes.get(speaker.scene)?.tokens.get(speaker.token);
        const actor = token?.actor;
        if (!actor?.isOwner || !hasTalent(actor, 'Orthoproxy')) continue;

        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = `Orthoproxy: Resist Mind Influence - ${actor.name}`;
        button.addEventListener('click', () => {
            actor.setupSkillTest(
                {key: 'discipline'},
                {
                    fields: {difficulty: 'challenging'},
                    appendTitle: ' - Orthoproxy'
                }
            ).then(testResult => {
                if (testResult?.succeeded) {
                    ui.notifications.info(`${actor.name} succeeded with Orthoproxy; ignore the mind-influencing effect.`);
                }
            }).catch(error => {
                console.error('Orthoproxy resistance test failed.', error);
                ui.notifications.error(`Orthoproxy resistance test failed: ${error.message}`);
            });
        });
        actions.push(button);
    }
    if (!actions.length) return;

    const container = document.createElement('div');
    container.className = 'malexp-orthoproxy-actions';
    const note = document.createElement('p');
    note.textContent = 'Use only when the power or ritual would influence the character’s mind.';
    container.append(note, ...actions);
    (root.querySelector('.message-content') ?? root).append(container);
};

const addTrueGritCriticalHandler = (message, html) => {
    const root = getHtmlRoot(html);
    const targetActor = message.type === 'opposed'
        ? fromUuidSync(message.system?.targetTokenUuid)?.actor
        : null;
    const actor = targetActor ?? actorFromSpeaker(message.speaker);
    if (!root || !actor || !hasTalent(actor, 'True Grit') ||
        root.dataset.malexpTrueGrit === 'true') return;

    root.dataset.malexpTrueGrit = 'true';
    root.addEventListener('click', event => {
        const target = event.target instanceof Element ? event.target : null;
        const link = target?.closest('a.table-roll[data-table^="crit"]');
        if (!link || !root.contains(link)) return;

        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        const rollCritical = async () => {
            const roll = await new Roll(link.dataset.formula).roll();
            const severity = Math.max(1, Number(roll.total) - 5);
            const chatData = {
                flavor: `Critical Severity after True Grit: ${roll.total} - 5 = ${severity} (minimum 1)`,
                speaker: ChatMessage.getSpeaker({actor})
            };
            ChatMessage.applyRollMode(chatData, game.settings.get('core', 'rollMode'));
            await roll.toMessage(chatData);
            await game.impmal.tables.rollTable(link.dataset.table, String(severity), {
                showRoll: false,
                chatData,
                actor
            });
        };
        rollCritical().catch(error => {
            console.error('True Grit critical roll failed.', error);
            ui.notifications.error(`True Grit critical roll failed: ${error.message}`);
        });
    }, true);
};

const applyBlisteringEvasionPenalty = test => {
    const targets = test.context?.targetSpeakers ?? [];
    if (targets.length !== 1 || test.context.blisteringEvasionApplied) return;

    const actor = actorFromSpeaker(targets[0]);
    const combat = game.combat;
    const evasion = actor?.getFlag('malexp', 'blisteringEvasion');
    if (!combat?.started || evasion?.combatId !== combat.id || !Number.isFinite(Number(evasion.count))) return;

    const penalty = Math.max(0, Number(evasion.count)) * 10;
    if (!penalty || !Number.isFinite(Number(test.data.target))) return;
    test.data.target -= penalty;
    test.context.blisteringEvasionApplied = true;
    test.context.blisteringEvasionPenalty = penalty;
};

const installBlisteringEvasionAutomation = () => {
    const testClasses = game.impmal?.testClasses ?? {};
    const requiredClasses = ['SkillTest', 'PowerTest', 'WeaponTest', 'TraitTest'];
    const missingClasses = requiredClasses.filter(name => !testClasses[name]?.prototype?.runPreScripts);
    if (missingClasses.length) {
        throw new Error(`Blistering Evasion could not find test handlers: ${missingClasses.join(', ')}.`);
    }

    for (const testClass of new Set([
        testClasses.SkillTest,
        testClasses.PowerTest,
        testClasses.WeaponTest,
        testClasses.TraitTest
    ].filter(Boolean))) {
        const prototype = testClass.prototype;
        if (typeof prototype?.runPreScripts !== 'function' ||
            prototype.runPreScripts.malexpBlisteringEvasion) continue;

        const runPreScripts = prototype.runPreScripts;
        const wrappedRunPreScripts = async function (...args) {
            await runPreScripts.apply(this, args);
            applyBlisteringEvasionPenalty(this);
        };
        wrappedRunPreScripts.malexpBlisteringEvasion = true;
        prototype.runPreScripts = wrappedRunPreScripts;
    }
};

const clearBlisteringEvasionAtTurn = (combat, changed) => {
    if (!game.user.isGM || !('turn' in changed || 'round' in changed)) return;
    const actor = combat.combatant?.actor;
    const evasion = actor?.getFlag('malexp', 'blisteringEvasion');
    if (evasion?.combatId === combat.id) {
        actor.unsetFlag('malexp', 'blisteringEvasion').catch(error => {
            console.error('Could not clear Blistering Evasion at the start of the actor’s turn.', error);
            ui.notifications.error(`Could not clear Blistering Evasion: ${error.message}`);
        });
    }
};

const installBastionOpposedResultForMessage = message => {
    if (message.type === 'opposed') installBastionOpposedResult(message.system);
};

Hooks.on('init', () => {
    ensureActiveEffectChangesSchema();
    foundry.utils.mergeObject(game.impmal.config.disciplines, {
        nurglitePowers: 'Nurglite Powers'
    });

    foundry.utils.mergeObject(game.impmal.config.npcRoles, {
        master: 'Master',
        overseer: 'Overseer '
    });

    foundry.utils.mergeObject(game.impmal.config.actions, {
        riteOfStaticOverload: {label: 'Rite of Static Overload'},
        telecryptographerEncrypt: {label: 'Telecryptographer: Encrypt Allied Communications'}
    });

    foundry.utils.mergeObject(game.impmal.config.weaponArmourTraits, {
        accurate: 'Accurate',
        fast: 'Fast',
        sanctified: 'Sanctified',
        storm: 'Storm (X)',
        twinLinked: 'Twin-Linked',
        tripleLinked: 'Triple-Linked',
        vratine: 'Vratine',
        quadLinked: 'Quad-Linked',
        haywire: 'Haywire (X)',
        luminagen: 'Luminagen',
        transonic: 'Transonic',
        gyroStabilized: 'Gyro-Stabilized',
        vespid: 'Vespid',
        grav: 'Grav',
        gauss: 'Gauss',
        phase: 'Phase',
        tesla: 'Tesla',
    });

    game.impmal.config.weaponTraitEffects ??= {};
    foundry.utils.mergeObject(game.impmal.config.weaponTraitEffects, {
        gauss: {
            name: 'Gauss',
            system: {
                transferData: { documentType: 'Item' },
                scriptData: [
                    {
                        label: 'Gauss: +5 to Severity',
                        trigger: 'preRollWeaponTest',
                        script: 'args.data.critModifier = (args.data.critModifier || 0) + 5;'
                    },
                    {
                        label: 'Gauss: Critical if it ends in 9',
                        trigger: 'rollWeaponTest',
                        script: "if (args.result.outcome === 'success' && !args.result.critical && (args.result.roll % 10 === 9)) { args.result.critical = true; }"
                    }
                ]
            }
        },
        tesla: {
            name: 'Tesla',
            system: {
                transferData: { documentType: 'Item' },
                scriptData: [{
                    label: 'Tesla: Arc Jump',
                    trigger: 'applyDamage',
                    script: `
                    let attackerTest = args.opposed?.attackerTest;
                    if (!attackerTest) return;

                    let context = args.context;
                    let isFirstLink = !context.teslaChain;
                    context.teslaChain = context.teslaChain || new Set();

                    let qualifies = args.excess > 0; // The hit incapacitates/kills
                    if (isFirstLink) {
                        let digit = attackerTest.result.roll % 10;
                        qualifies = qualifies || digit === 9 || digit === 0;
                    }
                    if (!qualifies) return;

                    let currentToken = args.actor.getActiveTokens()[0];
                    if (!currentToken) return;
                    context.teslaChain.add(currentToken.id);

                    let regions = currentToken.document.regions;
                    if (!regions || regions.size === 0) return; // No Region defined, cannot determine proximity

                    let attackerToken = attackerTest.actor.getActiveTokens()[0];

                    let candidates = canvas.tokens.placeables.filter(t =>
                        !context.teslaChain.has(t.id) &&
                        t.id !== attackerToken?.id &&
                        t.document.regions.size > 0 &&
                        [...t.document.regions].some(r => regions.has(r))
                    );
                    if (!candidates.length) return;

                    let index = Math.floor(CONFIG.Dice.randomUniform() * candidates.length);
                    let target = candidates[index];
                    context.teslaChain.add(target.id);

                    if (!target.actor?.applyDamage) return;

                    ChatMessage.create({
                        content: '<p><i class="fa-solid fa-bolt"></i> Tesla: the arc jumps to ' + target.name + '</p>',
                        speaker: ChatMessage.getSpeaker({actor: attackerTest.actor})
                    });

                    target.actor.applyDamage(args.opposed.damage, {
                        ignoreAP: false,
                        location: 'body',
                        message: true,
                        opposed: args.opposed,
                        context
                    });
                `,
                }]
            }
        },
        Accurate: {
        name: 'Accurate',
        system: {
            transferData: { documentType: 'Item' },
            scriptData: [
                {
                    label: 'Accurate: +1 SL when Aiming',
                    trigger: 'dialog',
                    script: "args.fields.SL++;",
                    options: {
                        hideScript: "return !(args.weapon?.system.isRanged && args.actor.statuses.has('aim'));",
                        activateScript: "return args.weapon?.system.isRanged && args.actor.statuses.has('aim');"
                    }
                },
                {
                    label: 'Accurate: Aimed Marker',
                    trigger: 'preRollWeaponTest',
                    script: "args.context.accurateAimed = args.item.system.isRanged && args.actor.statuses.has('aim');"
                },
                {
                    label: 'Accurate: Extra Damage per SL',
                    trigger: 'rollWeaponTest',
                    script: `
                        if (!args.context.accurateAimed) return;
                        let sl = Math.max(0, args.result.SL || 0);
                        let bsBonus = args.actor.system.characteristics.bs.bonus;
                        let bonus = Math.min(Math.floor(sl / 2), bsBonus);
                        if (bonus > 0) {
                            args.result.additionalDamage = (args.result.additionalDamage || 0) + bonus;
                        }

                    `
                }]
            }
        },
        fast: {
            name: 'Fast',
            system: {
                transferData: { documentType: 'Item' },
                scriptData: [{
                    label: 'Fast: -2 SL when attempting to Parry',
                    trigger: 'dialog',
                    script: "args.fields.SL -= 2;",
                    options: {
                        hideScript: "return !args.actor.defendingAgainst || !args.weapon;",
                        activateScript: "return !!args.actor.defendingAgainst && !!args.weapon;"
                    }
                }]
            }
        },
        inflict: {
            name: 'Inflict (X)',
            system: {
                transferData: { documentType: 'Item' },
                scriptData: [{
                    label: 'Inflict: apply weapon conditions',
                    trigger: 'applyDamage',
                    script: `
                        let conditions = (args.item?.system?.traits?.list || [])
                            .filter(trait => trait.key === 'inflict' && trait.value)
                            .map(trait => String(trait.value).toLowerCase());
                        for (let condition of conditions) {
                            if (args.actor?.toggleStatusEffect) {
                                args.actor.toggleStatusEffect(condition, {active: true});
                            }
                        }
                    `
                }]
            }
        },
        twinLinked: {
            name: 'Twin-Linked',
            system: {
                transferData: { documentType: 'Item' },
                scriptData: [{
                    label: 'Twin-Linked: +1 SL',
                    trigger: 'dialog',
                    script: 'args.fields.SL++;'
                }, {
                    label: 'Twin-Linked: additional hit at SL 4+',
                    trigger: 'rollWeaponTest',
                    script: 'if ((args.result.SL || 0) >= 4) args.result.additionalHits = (args.result.additionalHits || 0) + 1;'
                }]
            }
        },
        tripleLinked: {
            name: 'Triple-Linked',
            system: {
                transferData: { documentType: 'Item' },
                scriptData: [{
                    label: 'Triple-Linked: +2 SL',
                    trigger: 'dialog',
                    script: 'args.fields.SL += 2;'
                }, {
                    label: 'Triple-Linked: additional hit at SL 3+',
                    trigger: 'rollWeaponTest',
                    script: 'if ((args.result.SL || 0) >= 3) args.result.additionalHits = (args.result.additionalHits || 0) + 1;'
                }]
            }
        },
        quadLinked: {
            name: 'Quad-Linked',
            system: {
                transferData: { documentType: 'Item' },
                scriptData: [{
                    label: 'Quad-Linked: +3 SL',
                    trigger: 'dialog',
                    script: 'args.fields.SL += 3;'
                }, {
                    label: 'Quad-Linked: additional hit at SL 2+',
                    trigger: 'rollWeaponTest',
                    script: 'if ((args.result.SL || 0) >= 2) args.result.additionalHits = (args.result.additionalHits || 0) + 1;'
                }]
            }
        },
        gyroStabilized: {
            name: 'Gyro-Stabilized',
            system: {
                transferData: { documentType: 'Item' },
                scriptData: [{
                    label: 'Gyro-Stabilized: effective range is Long',
                    trigger: 'preRollWeaponTest',
                    script: 'if (args.item?.system?.isRanged) args.context.gyroStabilized = true;'
                }]
            }
        },
        transonic: {
            name: 'Transonic',
            system: {
                transferData: { documentType: 'Item' },
                scriptData: [{
                    label: 'Transonic: ignores armour',
                    trigger: 'preApplyDamage',
                    script: 'args.ignoreAP = true;'
                }]
            }
        },
        sanctified: {
            name: 'Sanctified',
            system: {
                transferData: { documentType: 'Item' },
                scriptData: [{
                    label: 'Sanctified: Holy damage',
                    trigger: 'preApplyDamage',
                    script: 'args.holy = true;'
                }]
            }
        },
        vespid: {
            name: 'Vespid',
            system: {
                transferData: { documentType: 'Item' },
                scriptData: [{
                    label: 'Vespid: user restriction',
                    trigger: 'preRollWeaponTest',
                    script: "if (!String(args.actor?.system?.species || '').toLowerCase().includes('vespid')) args.result = { ...(args.result || {}), success: false, failed: true };"
                }]
            }
        },
        haywire: {
            name: 'Haywire (X)',
            system: {
                transferData: { documentType: 'Item' },
                scriptData: [{
                    label: 'Haywire: resolve effect on hit',
                    trigger: 'applyDamage',
                    script: `
                        let trait = args.item?.system?.traits?.list?.find(t => t.key === 'haywire');
                        let bonus = Number(trait?.value || 0);
                        let roll = Math.ceil(CONFIG.Dice.randomUniform() * 10);
                        let total = roll + bonus;
                        let effect = total <= 2 ? 'No noticeable effect.' :
                            total <= 4 ? '-1 SL to powered technology actions; Power Armour Speed becomes Slow.' :
                            total <= 6 ? '-2 SL to powered technology actions; Power Armour Speed becomes Slow.' :
                            total <= 8 ? '-2 SL and Disadvantage to powered technology actions; Power Armour Speed becomes no movement.' :
                            'As above; the effect lasts 1d5 additional rounds.';
                        args.context.haywire = Math.max(args.context.haywire || 0, total);
                        ChatMessage.create({
                            content: '<p><strong>Haywire (' + bonus + ')</strong>: ' + roll + ' + ' + bonus + ' = ' + total + '. ' + effect + '</p>',
                            speaker: ChatMessage.getSpeaker({actor: args.opposed?.attackerTest?.actor || args.actor})
                        });
                    `
                }]
            }
        },
        luminagen: {
            name: 'Luminagen',
            system: {
                transferData: { documentType: 'Item' },
                scriptData: [{
                    label: 'Luminagen: mark target',
                    trigger: 'applyDamage',
                    script: `
                        let rounds = 1 + Math.floor(CONFIG.Dice.randomUniform() * 5) + 1;
                        let ablaze = Math.ceil(CONFIG.Dice.randomUniform() * 10) >= 9;
                        args.context.luminagenRounds = rounds;
                        if (ablaze && args.actor?.toggleStatusEffect) args.actor.toggleStatusEffect('ablaze', {active: true});
                        ChatMessage.create({
                            content: '<p><strong>Luminagen</strong>: target is affected for ' + rounds + ' rounds.' + (ablaze ? ' The target becomes Ablaze.' : '') + '</p>',
                            speaker: ChatMessage.getSpeaker({actor: args.opposed?.attackerTest?.actor || args.actor})
                        });
                    `
                }]
            }
        },
        phase: {
            name: 'Phase',
            system: {
                transferData: { documentType: 'Item' },
                scriptData: [
                    {
                        label: "Phase: Ignores Armour and Force Fields",
                        trigger: 'preApplyDamage',
                        script: `
                            args.ignoreAP = true;
                            if (args.locationData) args.locationData.field = null;
                        `
                    },
                    {
                        label: "Phase: Destruction against C'tan",
                        trigger: 'preApplyDamage',
                        script: `
                            let isCtan = args.actor.items.some(i => i.name === "C'tan");
                            if (!isCtan) return;

                            args.value = 0; // The attack deals no damage to the C'tan

                            new Roll("2d10").roll().then(heal => {
                                heal.toMessage({ flavor: "Phase: the C'tan regenerates", speaker: { alias: args.actor.name } });
                                let newWounds = Math.max(0, args.actor.system.combat.wounds.value - heal.total);
                                args.actor.update({ "system.combat.wounds.value": newWounds });
                            });

                            this.item.delete();
                        `
                    }
                ]
            }
        },

        grav: {
            name: 'Grav',
            system: {
                transferData: { documentType: 'Item' },
                scriptData: [
                    {
                        label: "Grav: Adds Armour Rating to Damage",
                        trigger: 'preApplyDamage',
                        script: `
                            let armourBonus = (args.modifiers || [])
                                .filter(m => m.armour)
                                .reduce((sum, m) => sum - Number(m.value || 0), 0);
                            if (armourBonus < 0) {
                                args.woundsGained = (args.woundsGained || 0) + armourBonus;
                            }
                        `
                    }
                ]
            }
        }
    });


    foundry.utils.mergeObject(game.impmal.config.traitHasValue, {
        storm: true,
        haywire: true
    
    
});
});

Hooks.once('ready', async () => {
    installAegisOfContemptAutomation();
    installBlisteringEvasionAutomation();
    for (const message of game.messages?.contents || []) {
        installBastionOpposedResultForMessage(message);
    }
    Hooks.on('createChatMessage', installBastionOpposedResultForMessage);
    Hooks.on('renderChatMessage', addBastionOfHatredActions);
    Hooks.on('renderChatMessageHTML', addBastionOfHatredActions);
    Hooks.on('renderChatMessage', addSilenceTheWitchActions);
    Hooks.on('renderChatMessageHTML', addSilenceTheWitchActions);
    Hooks.on('renderChatMessage', addOrthoproxyActions);
    Hooks.on('renderChatMessageHTML', addOrthoproxyActions);
    Hooks.on('renderChatMessage', addTrueGritCriticalHandler);
    Hooks.on('renderChatMessageHTML', addTrueGritCriticalHandler);
    Hooks.on('renderActorSheet', addAbidingResilienceAction);
    Hooks.on('renderActorSheetV2', addAbidingResilienceAction);
    Hooks.on('renderActorSheet', addMovementTalentActions);
    Hooks.on('renderActorSheetV2', addMovementTalentActions);
    Hooks.on('renderActorSheet', addPilotingTalentActions);
    Hooks.on('renderActorSheetV2', addPilotingTalentActions);
    Hooks.on('renderActorSheet', addStealthTalentActions);
    Hooks.on('renderActorSheetV2', addStealthTalentActions);
    Hooks.on('renderActorSheet', addTechTalentActions);
    Hooks.on('renderActorSheetV2', addTechTalentActions);
    Hooks.on('updateCombat', clearBlisteringEvasionAtTurn);
    Hooks.on('updateCombat', updateTechTalentCombatState);

    const resets = [];
    for (const actor of game.actors?.contents || []) {
        const flags = actor.flags?.malexp || {};
        for (const key of Object.keys(flags)) {
            if ((key.startsWith('talented_') && key.endsWith('_used')) ||
                key === 'surefoot_wayfinder_session_used') {
                resets.push(actor.unsetFlag('malexp', key));
            }
        }
    }
    await Promise.all(resets);
});