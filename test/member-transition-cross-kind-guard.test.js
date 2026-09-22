'use strict';

const fs =
    require('node:fs');

const path =
    require('node:path');

const sqlite3 =
    require('sqlite3');

const test =
    require('node:test');

const assert =
    require('node:assert/strict');

const Domain =
    require(
        '../lib/member-transition-intake'
    );

function openDatabase() {
    return new sqlite3.Database(
        ':memory:'
    );
}

function exec(
    db,
    sql
) {
    return new Promise(
        (resolve, reject) => {
            db.exec(
                sql,
                err => {
                    if (err) {
                        reject(err);
                        return;
                    }

                    resolve();
                }
            );
        }
    );
}

function all(
    db,
    sql,
    params = []
) {
    return new Promise(
        (resolve, reject) => {
            db.all(
                sql,
                params,
                (err, rows) => {
                    if (err) {
                        reject(err);
                        return;
                    }

                    resolve(
                        rows || []
                    );
                }
            );
        }
    );
}

function close(
    db
) {
    return new Promise(
        (resolve, reject) => {
            db.close(
                err => {
                    if (err) {
                        reject(err);
                        return;
                    }

                    resolve();
                }
            );
        }
    );
}

async function fixture() {
    const db =
        openDatabase();

    await exec(
        db,
        `
        CREATE TABLE youth (
            id INTEGER PRIMARY KEY,
            name TEXT NOT NULL
        );

        CREATE TABLE member_transition_intakes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,

            youth_id INTEGER NOT NULL,

            intake_version TEXT NOT NULL
                DEFAULT 'member-transition-v1',

            intake_kind TEXT NOT NULL
                CHECK (
                    intake_kind IN (
                        'adult_historical',
                        'accelerated_confirmation'
                    )
                ),

            status TEXT NOT NULL
                DEFAULT 'draft',

            UNIQUE (
                youth_id,
                intake_version,
                intake_kind
            )
        );

        INSERT INTO youth (
            id,
            name
        )
        VALUES (
            1,
            'Cross Kind Test Member'
        );
        `
    );

    return db;
}

test(
    'same transition kind remains idempotent',
    async () => {
        const db =
            await fixture();

        try {
            const first =
                await Domain
                    .createIntake(
                        db,
                        {
                            youthId: 1,
                            intakeKind:
                                'adult_historical'
                        }
                    );

            const second =
                await Domain
                    .createIntake(
                        db,
                        {
                            youthId: 1,
                            intakeKind:
                                'adult_historical'
                        }
                    );

            assert.equal(
                Number(second.id),
                Number(first.id)
            );

            const rows =
                await all(
                    db,
                    `
                    SELECT *
                    FROM member_transition_intakes
                    `
                );

            assert.equal(
                rows.length,
                1
            );

            assert.equal(
                rows[0].intake_kind,
                'adult_historical'
            );
        } finally {
            await close(db);
        }
    }
);

test(
    'accelerated transition is rejected after Adult Historical Intake',
    async () => {
        const db =
            await fixture();

        try {
            await Domain
                .createIntake(
                    db,
                    {
                        youthId: 1,
                        intakeKind:
                            'adult_historical'
                    }
                );

            await assert.rejects(
                () =>
                    Domain
                        .createIntake(
                            db,
                            {
                                youthId: 1,
                                intakeKind:
                                    'accelerated_confirmation'
                            }
                        ),
                error =>
                    error &&
                    error.code ===
                        'TRANSITION_KIND_CONFLICT'
            );

            const rows =
                await all(
                    db,
                    `
                    SELECT intake_kind
                    FROM member_transition_intakes
                    `
                );

            assert.deepEqual(
                rows.map(
                    row =>
                        row.intake_kind
                ),
                [
                    'adult_historical'
                ]
            );
        } finally {
            await close(db);
        }
    }
);

test(
    'Adult Historical Intake is rejected after accelerated transition',
    async () => {
        const db =
            await fixture();

        try {
            await Domain
                .createIntake(
                    db,
                    {
                        youthId: 1,
                        intakeKind:
                            'accelerated_confirmation'
                    }
                );

            await assert.rejects(
                () =>
                    Domain
                        .createIntake(
                            db,
                            {
                                youthId: 1,
                                intakeKind:
                                    'adult_historical'
                            }
                        ),
                error =>
                    error &&
                    error.code ===
                        'TRANSITION_KIND_CONFLICT'
            );

            const rows =
                await all(
                    db,
                    `
                    SELECT intake_kind
                    FROM member_transition_intakes
                    `
                );

            assert.deepEqual(
                rows.map(
                    row =>
                        row.intake_kind
                ),
                [
                    'accelerated_confirmation'
                ]
            );
        } finally {
            await close(db);
        }
    }
);

test(
    'createIntake performs cross-kind check inside an immediate transaction',
    () => {
        const source =
            fs.readFileSync(
                path.join(
                    __dirname,
                    '..',
                    'lib/member-transition-intake.js'
                ),
                'utf8'
            );

        const start =
            source.indexOf(
                'async function createIntake'
            );

        const end =
            source.indexOf(
                'function normalizeReportedMinistry',
                start
            );

        assert.ok(
            start >= 0 &&
            end > start
        );

        const region =
            source.slice(
                start,
                end
            );

        assert.match(
            region,
            /withImmediateTransaction/
        );

        assert.match(
            region,
            /TRANSITION_KIND_CONFLICT/
        );

        assert.match(
            region,
            /WHERE youth_id = \?[\s\S]*AND intake_version = \?/
        );
    }
);
