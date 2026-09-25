'use strict';

const assert =
    require('node:assert/strict');

const fs =
    require('node:fs');

const path =
    require('node:path');

const {
    test
} =
    require('node:test');

const SERVER =
    fs.readFileSync(
        path.resolve(
            __dirname,
            '..',
            'server.js'
        ),
        'utf8'
    );

test(
    'server uses explicit HTTP server instead of direct Express app.listen',
    () => {
        assert.match(
            SERVER,
            /http\.createServer\(\s*app\s*\)/
        );

        assert.match(
            SERVER,
            /httpServer\.listen\(\s*PORT/
        );

        assert.doesNotMatch(
            SERVER,
            /\bapp\.listen\(\s*PORT/
        );
    }
);

test(
    'Socket.IO authentication reuses canonical portal authorization and legal acceptance',
    () => {
        assert.match(
            SERVER,
            /createCampfireChallengeRealtime\(\{/
        );

        assert.match(
            SERVER,
            /loadAuthorizationContext\(\s*request\s*\)/
        );

        assert.match(
            SERVER,
            /legalAcceptanceStore\s*\.\s*requiresCurrentAcceptance\(\s*auth\.userId\s*\)/
        );

        assert.match(
            SERVER,
            /authorizationHasPermission\(\s*auth,\s*'access_discipleship'\s*\)/
        );

        assert.match(
            SERVER,
            /authorizationHasPermission\(\s*auth,\s*'edit_entries'\s*\)/
        );
    }
);

test(
    'Phase 3 engine schema is verified before realtime server begins listening',
    () => {
        const schema =
            SERVER.indexOf(
                'ensureCampfireChallengeEngineSchema'
            );

        const realtime =
            SERVER.indexOf(
                'initializeCampfireChallengeRealtime();'
            );

        const listen =
            SERVER.indexOf(
                'httpServer.listen('
            );

        assert.ok(
            schema >= 0
        );

        assert.ok(
            realtime > schema
        );

        assert.ok(
            listen > realtime
        );
    }
);

test(
    'realtime transport does not introduce a second authentication token system',
    () => {
        assert.doesNotMatch(
            SERVER,
            /socket[_-]?token/i
        );

        assert.doesNotMatch(
            SERVER,
            /realtime[_-]?token/i
        );

        assert.doesNotMatch(
            SERVER,
            /jwt\.sign\(/i
        );
    }
);


test(
    'authoritative engine service creation is deferred until realtime startup',
    () => {
        const initializer =
            SERVER.indexOf(
                'async function initializeCampfireChallengeRealtime()'
            );

        const lazyDeclaration =
            SERVER.indexOf(
                'let campfireChallengeEngine ='
            );

        assert.ok(
            lazyDeclaration >= 0
        );

        assert.ok(
            initializer > lazyDeclaration
        );

        const beforeInitializer =
            SERVER.slice(
                0,
                initializer
            );

        assert.doesNotMatch(
            beforeInitializer,
            /CampfireChallengeEngine\s*\.\s*createCampfireChallengeEngineService\(\{\s*database:\s*db/
        );

        const initializerSource =
            SERVER.slice(
                initializer,
                initializer + 5000
            );

        assert.match(
            initializerSource,
            /campfireChallengeEngine\s*=\s*CampfireChallengeEngine\s*\.\s*createCampfireChallengeEngineService\(\{\s*database:\s*db/
        );
    }
);

test(
    'controller device lease schema and service are initialized before Socket.IO begins listening',
    () => {
        assert.match(
            SERVER,
            /require\('\.\/lib\/campfire-challenge-device-lease'\)/
        );

        const engineSchema =
            SERVER.indexOf(
                'ensureCampfireChallengeEngineSchema'
            );

        const leaseSchema =
            SERVER.indexOf(
                'ensureCampfireChallengeDeviceLeaseSchema'
            );

        const realtime =
            SERVER.indexOf(
                'initializeCampfireChallengeRealtime();'
            );

        const listen =
            SERVER.indexOf(
                'httpServer.listen('
            );

        assert.ok(
            engineSchema >= 0
        );

        assert.ok(
            leaseSchema >
            engineSchema
        );

        assert.ok(
            realtime >
            leaseSchema
        );

        assert.ok(
            listen >
            realtime
        );

        assert.match(
            SERVER,
            /createCampfireChallengeDeviceLeaseService\(\{/
        );

        assert.match(
            SERVER,
            /deviceLeaseService:\s*campfireChallengeDeviceLease/
        );
    }
);
