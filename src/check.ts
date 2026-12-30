enum ListResult {
    ON_LIST,
    NOT_ON_LIST,
    EMPTY_LIST,
}

interface PullRequestCheckInput {
    number: number;
    headRef: string;
    baseRef: string;
    headLabel?: string;
    baseLabel?: string;
    headRepoId: number | null | undefined;
    baseRepoId: number;
    allowedBranches: string[];
    forbiddenBranches: string[];
    local: boolean;
}

interface PullRequestCheckOutcome {
    allowed: boolean;
    infos: string[];
    warnings: string[];
    failureMessage?: string;
}

function listContains(branch: string, list: string[], label?: string): ListResult {
    if (list.length == 0)
        return ListResult.EMPTY_LIST;

    if (list.some(item => {
        const target = label !== undefined && item.includes(':') ? label : branch;
        return new RegExp(`^${item}$`).test(target);
    })) {
        return ListResult.ON_LIST;
    } else {
        return ListResult.NOT_ON_LIST;
    }
}

function formatSourceAndTarget(
    list: string[],
    headRef: string,
    baseRef: string,
    headLabel?: string,
    baseLabel?: string
): { source: string; target: string } {
    const usesRepoQualifier = list.some(item => item.includes(':'));
    if (usesRepoQualifier && headLabel !== undefined) {
        return {
            source: headLabel,
            target: baseLabel ?? baseRef,
        };
    }
    return { source: headRef, target: baseRef };
}

function evaluatePullRequest(input: PullRequestCheckInput): PullRequestCheckOutcome {
    const warnings: string[] = [];
    const infos: string[] = [];
    const {
        number,
        headRef,
        baseRef,
        headLabel,
        baseLabel,
        headRepoId,
        baseRepoId,
        allowedBranches,
        forbiddenBranches,
        local,
    } = input;

    if (allowedBranches.length > 0 && forbiddenBranches.length > 0) {
        warnings.push(
            "You should either specify a allowlist or a denylist, not both at the same time. " +
            "The allowlist will be used."
        );
    } else if (!local && allowedBranches.length == 0 && forbiddenBranches.length == 0) {
        warnings.push("Both the allowlist and the denylist are empty.");
        return { allowed: true, infos, warnings };
    }

    const sourceDisplay = headLabel ?? headRef;
    const targetDisplay = baseLabel ?? baseRef;
    infos.push(`Pull request #${number}: ${sourceDisplay} -> ${targetDisplay}`);
    infos.push(`Allowed Branches: ${JSON.stringify(allowedBranches)}`);
    infos.push(`Forbidden Branches: ${JSON.stringify(forbiddenBranches)}`);
    infos.push(`Local Only: ${local}`);

    if (local && (headRepoId == null || headRepoId !== baseRepoId)) {
        return {
            allowed: false,
            infos,
            warnings,
            failureMessage:
                `The pull request is forbidden. ` +
                `Due to the 'local' setting only pull requests from the base repository are allowed.`,
        };
    }

    if (local && allowedBranches.length == 0 && forbiddenBranches.length == 0) {
        infos.push("The pull request is allowed. Source branch is from the local repository.");
        return { allowed: true, infos, warnings };
    }

    const allowDecision = listContains(headRef, allowedBranches, headLabel);
    const denyDecision = listContains(headRef, forbiddenBranches, headLabel);

    if (allowDecision == ListResult.ON_LIST) {
        const { source } = formatSourceAndTarget(allowedBranches, headRef, baseRef, headLabel, baseLabel);
        infos.push(`The pull request is allowed. Branch '${source}' has been found on the allowlist.`);
        return { allowed: true, infos, warnings };
    } else if (allowDecision == ListResult.NOT_ON_LIST) {
        const { source, target } = formatSourceAndTarget(allowedBranches, headRef, baseRef, headLabel, baseLabel);
        return {
            allowed: false,
            infos,
            warnings,
            failureMessage:
                `The pull request is forbidden. ` +
                `Branch '${source}' hasn't been found on the allowlist for '${target}'.`,
        };
    } else if (denyDecision == ListResult.ON_LIST) {
        const { source, target } = formatSourceAndTarget(forbiddenBranches, headRef, baseRef, headLabel, baseLabel);
        return {
            allowed: false,
            infos,
            warnings,
            failureMessage:
                `The pull request is forbidden. ` +
                `Branch '${source}' has been found on the denylist for '${target}'.`,
        };
    } else {
        const { source } = formatSourceAndTarget(forbiddenBranches, headRef, baseRef, headLabel, baseLabel);
        infos.push(`The pull request is allowed. Branch '${source}' hasn't been found on the denylist.`);
        return { allowed: true, infos, warnings };
    }
}

export { listContains, ListResult, evaluatePullRequest };
export type { PullRequestCheckInput, PullRequestCheckOutcome };
