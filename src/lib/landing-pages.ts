// The XML Sitemap Pages sheet uses shorter URLs for these published CMS
// records. Each pair was matched by full title. Never guess based on a prefix.
const publishedAliases = new Map([
    ['the-judgment-day-wwe', 'the-judgment--wwe'],
    ['omaha-supernovas-pvf', 'omaha-supernovas'],
    ['atlanta-vibe-pvf', 'atlanta-vibe'],
    ['orlando-valkyries-pvf', 'orlando-valkyries'],
    ['grand-rapids-rise-pvf', 'grand-rapids-rise'],
    ['columbus-fury-pvf', 'columbus-fury'],
    ['indy-ignite-pvf', 'indy-ignite'],
    ['san-diego-mojo-pvf', 'san-diego-mojo'],
    ['vegas-thrill-pvf', 'vegas-thrill'],
    ['team-italy-national-team', 'team-italy'],
    ['team-poland-national-team', 'team-poland'],
    ['team-japan-national-team', 'team-japan'],
    ['team-brazil-national-team', 'team-brazil'],
    ['team-turkey-national-team', 'team-turkey'],
    ['usa-swimming-national-team', 'usa-swimming'],
    ['swimming-australia-national-team', 'swimming-australia'],
    ['swimming-canada-national-team', 'swimming-canada'],
    ['british-swimming-national-team', 'british-swimming'],
    ['team-france-swimming-national-team', 'team-france-swimming'],
    ['team-italy-swimming-national-team', 'team-italy-swimming'],
    ['team-japan-swimming-national-team', 'team-japan-swimming'],
    ['team-germany-swimming-national-team', 'team-germany-swimming'],
    ['team-hungary-swimming-national-team', 'team-hungary-swimming'],
    ['california-aquatics-club', 'california-aquatics'],
    ['longhorn-aquatics-club', 'longhorn-aquatics'],
    ['indiana-swim-club-club', 'indiana-swim-club'],
    ['sun-devil-swimming-club', 'sun-devil-swimming'],
    ['mission-viejo-nadadores-club', 'mission-viejo-nadadores'],
    ['florida-gators-swim-club-club', 'florida-gators-swim-club'],
    ['sandpipers-of-nevada-club', 'sandpipers-of-nevada'],
    ['swimmac-carolina-club', 'swimmac-carolina'],
    ['alto-swim-club-club', 'alto-swim-club'],
    ['usa-surfing-national-team', 'usa-surfing'],
    ['surfing-australia-national-team', 'surfing-australia'],
    ['cbsurf-brazil-national-team', 'cbsurf-brazil'],
    ['federation-francaise-de-surf-national-team', 'federation-francaise-de-surf'],
    ['nippon-surfing-association-national-team', 'nippon-surfing-association'],
    ['surfing-south-africa-national-team', 'surfing-south-africa'],
    ['o-neill-team', 'oneill-team'],
    ['chicago-hounds-mlr', 'chicago-hounds'],
    ['seattle-seawolves-mlr', 'seattle-seawolves'],
    ['california-legion-mlr', 'california-legion'],
    ['old-glory-dc-mlr', 'old-glory-dc'],
    ['new-england-free-jacks-mlr', 'new-england-free-jacks'],
    ['anthem-rc-mlr', 'anthem-rc'],
    ['northampton-saints-premiership', 'northampton-saints'],
    ['bulls-urc', 'bulls'],
    ['queensland-reds-super-rugby', 'queensland-reds'],
    ['hurricanes-super-rugby', 'hurricanes'],
    ['crusaders-super-rugby', 'crusaders'],
    ['leinster-urc', 'leinster'],
    ['toulouse-top-14', 'toulouse'],
    ['saracens-premiership', 'saracens'],
    ['springboks-south-africa-national-team', 'springboks'],
    ['all-blacks-new-zealand-national-team', 'all-blacks'],
    ['wallabies-australia-national-team', 'wallabies'],
])
const storedSlugs = new Map(Array.from(publishedAliases, ([stored, requested]) => [requested, stored]))

export function landingCandidates(slug: string) {
    const other = storedSlugs.get(slug) ?? publishedAliases.get(slug)
    return other ? [slug, other] : [slug]
}

// Keep existing links working. If an editor later publishes a separate page
// with the shorter slug, each published record gets its own address.
export function landingSlug(stored: string, published: ReadonlySet<string>) {
    const requested = publishedAliases.get(stored)
    return requested && !published.has(requested) ? requested : stored
}

export function resolveLandingPage<T extends { slug: string }>(slug: string, published: T[]) {
    const record = published.find(row => row.slug === slug)
        ?? published.find(row => row.slug === storedSlugs.get(slug))
    if (!record) return null
    return { ...record, slug: landingSlug(record.slug, new Set(published.map(row => row.slug))) }
}
