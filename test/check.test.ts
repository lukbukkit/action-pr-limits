import { describe, test, expect } from '@jest/globals';
import { listContains, ListResult, evaluatePullRequest } from '../src/check';

describe('listContains', () => {
    test('list contains the entry', () => {
        expect(listContains('development', ['fun', 'development'])).toBe(ListResult.ON_LIST);
        expect(listContains('development', ['fun', 'develop[a-z]+'])).toBe(ListResult.ON_LIST);
        expect(listContains('develop', ['fun', 'develop[a-z]*'])).toBe(ListResult.ON_LIST);
    });

    test('list doesn\'t contain the entry', () => {
        expect(listContains('main', ['ma'])).toBe(ListResult.NOT_ON_LIST);
        expect(listContains('main', ['fun', 'development'])).toBe(ListResult.NOT_ON_LIST);
        expect(listContains('devel', ['fun', 'develop[a-z]+'])).toBe(ListResult.NOT_ON_LIST);
    });

    test('list is empty', () => {
        expect(listContains('development', [])).toBe(ListResult.EMPTY_LIST);
        expect(listContains('main', [])).toBe(ListResult.EMPTY_LIST);
    });

    test('matches owner:branch against label when entry includes colon', () => {
        expect(listContains('main', ['microsoft:main'], 'microsoft:main')).toBe(ListResult.ON_LIST);
        expect(listContains('main', ['microsoft:main'], 'dpaulson45:main')).toBe(ListResult.NOT_ON_LIST);
        expect(listContains('release-1.0', ['microsoft:release-.*'], 'microsoft:release-1.0')).toBe(ListResult.ON_LIST);
        expect(listContains('main', ['main'], 'dpaulson45:main')).toBe(ListResult.ON_LIST);
    });
});

describe('evaluatePullRequest', () => {
    const baseInput = {
        number: 1398,
        headRef: 'main',
        baseRef: 'release',
        headLabel: 'dpaulson45:main',
        baseLabel: 'microsoft:release',
        headRepoId: 222,
        baseRepoId: 111,
        allowedBranches: ['main'],
        forbiddenBranches: [],
        local: false,
    };

    test('local=true rejects pull requests from forked repositories even if branch matches allowlist', () => {
        const result = evaluatePullRequest({ ...baseInput, local: true });
        expect(result.allowed).toBe(false);
        expect(result.failureMessage).toContain('local');
    });

    test('local=true rejects pull requests when headRepoId is null', () => {
        const result = evaluatePullRequest({ ...baseInput, headRepoId: null, local: true });
        expect(result.allowed).toBe(false);
        expect(result.failureMessage).toContain('local');
    });

    test('local=true allows pull requests from the base repository matching allowlist', () => {
        const result = evaluatePullRequest({
            ...baseInput,
            headLabel: 'microsoft:main',
            headRepoId: 111,
            local: true,
        });
        expect(result.allowed).toBe(true);
        expect(result.failureMessage).toBeUndefined();
    });

    test('local=true enforces repository check even when allowlist and denylist are both empty', () => {
        const forkResult = evaluatePullRequest({
            ...baseInput,
            allowedBranches: [],
            forbiddenBranches: [],
            local: true,
        });
        expect(forkResult.allowed).toBe(false);

        const localResult = evaluatePullRequest({
            ...baseInput,
            headLabel: 'microsoft:main',
            headRepoId: 111,
            allowedBranches: [],
            forbiddenBranches: [],
            local: true,
        });
        expect(localResult.allowed).toBe(true);
        expect(localResult.warnings).toHaveLength(0);
    });

    test('local=false preserves existing behavior for forks unless owner:branch is specified', () => {
        const branchOnly = evaluatePullRequest({ ...baseInput, local: false });
        expect(branchOnly.allowed).toBe(true);

        const ownerDenied = evaluatePullRequest({
            ...baseInput,
            allowedBranches: ['microsoft:main'],
            local: false,
        });
        expect(ownerDenied.allowed).toBe(false);
        expect(ownerDenied.failureMessage).toContain('dpaulson45:main');

        const ownerAllowed = evaluatePullRequest({
            ...baseInput,
            headLabel: 'microsoft:main',
            headRepoId: 111,
            allowedBranches: ['microsoft:main'],
            local: false,
        });
        expect(ownerAllowed.allowed).toBe(true);
    });

    test('owner:branch in denylist rejects matching fork and allows other sources', () => {
        const denied = evaluatePullRequest({
            ...baseInput,
            allowedBranches: [],
            forbiddenBranches: ['dpaulson45:.*'],
            local: false,
        });
        expect(denied.allowed).toBe(false);
        expect(denied.failureMessage).toContain('dpaulson45:main');

        const allowed = evaluatePullRequest({
            ...baseInput,
            headLabel: 'microsoft:main',
            headRepoId: 111,
            allowedBranches: [],
            forbiddenBranches: ['dpaulson45:.*'],
            local: false,
        });
        expect(allowed.allowed).toBe(true);
    });

    test('warns and allows when local=false and both lists are empty', () => {
        const result = evaluatePullRequest({
            ...baseInput,
            allowedBranches: [],
            forbiddenBranches: [],
            local: false,
        });
        expect(result.allowed).toBe(true);
        expect(result.warnings).toContain('Both the allowlist and the denylist are empty.');
    });

    test('warns and prefers allowlist when both allowlist and denylist are provided', () => {
        const result = evaluatePullRequest({
            ...baseInput,
            headLabel: 'microsoft:main',
            headRepoId: 111,
            allowedBranches: ['main'],
            forbiddenBranches: ['main'],
            local: false,
        });
        expect(result.allowed).toBe(true);
        expect(result.warnings.some(w => w.includes('allowlist will be used'))).toBe(true);
    });
});
