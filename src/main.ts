import * as core from '@actions/core';
import * as github from '@actions/github';
import {PullRequestEvent} from '@octokit/webhooks-types';
import {evaluatePullRequest} from './check.js';

function handlePullRequest(allowedBranches: string[], forbiddenBranches: string[], local: boolean): void {
    const pullRequestEvent = github.context.payload as PullRequestEvent;

    const outcome = evaluatePullRequest({
        number: pullRequestEvent.number,
        headRef: pullRequestEvent.pull_request.head.ref.toLowerCase(),
        baseRef: pullRequestEvent.pull_request.base.ref.toLowerCase(),
        headLabel: pullRequestEvent.pull_request.head.label?.toLowerCase(),
        baseLabel: pullRequestEvent.pull_request.base.label?.toLowerCase(),
        headRepoId: pullRequestEvent.pull_request.head.repo?.id,
        baseRepoId: pullRequestEvent.pull_request.base.repo.id,
        allowedBranches,
        forbiddenBranches,
        local,
    });

    for (const warning of outcome.warnings) {
        core.warning(warning);
    }
    for (const info of outcome.infos) {
        core.info(info);
    }
    if (!outcome.allowed && outcome.failureMessage) {
        core.setFailed(outcome.failureMessage);
    }
}

function getInputs(name: string): string[] {
    const input = core.getInput(name);

    return !input ? [] : input
        .split('\n')
        .filter(str => str !== '')
        .map(str => str.toLowerCase());
}

function main(): void {
    if (github.context.eventName !== "pull_request") {
        core.warning(`This action should only run, when the event is a pull request, ` +
            `but it's a ${github.context.eventName}`);
        return;
    }

    const allowedBranches = getInputs('allowlist').concat(getInputs('whitelist'));
    const forbiddenBranches = getInputs('denylist').concat(getInputs('blacklist'));
    const localInput = core.getInput('local').trim().toLowerCase();
    if (localInput !== '' && localInput !== 'true' && localInput !== 'false') {
        core.warning(`Invalid value '${localInput}' for 'local' input. Expected 'true' or 'false'; defaulting to 'false'.`);
    }
    const local = localInput === 'true';

    handlePullRequest(allowedBranches, forbiddenBranches, local);
}

main();
