const normalizeSkillKey = (skill) => String(skill || '').trim().toLowerCase();

export function buildUniversitySuggestions(analysisData) {
  const missing = analysisData?.gap_analysis?.missing_skills || [];
  const courses = analysisData?.course_analyses || [];
  const targetRole = analysisData?.targetRole || 'the target role';

  const lowestReadinessCourses = [...courses]
    .sort((a, b) => a.readiness - b.readiness)
    .slice(0, 2)
    .map((course) => course.courseName);

  const groups = [
    {
      title: 'Strengthen Core Technical Foundations',
      matcher: ['python', 'java', 'sql', 'programming', 'object-oriented programming', 'data structures', 'algorithms', 'system design', 'scala'],
      summary: 'Consolidate the programming and systems layer first so advanced role-specific topics have stronger prerequisites.',
    },
    {
      title: 'Modernize Delivery And Platform Skills',
      matcher: ['docker', 'kubernetes', 'ci/cd', 'devops', 'aws', 'cloud', 'data pipelines', 'data engineering'],
      summary: 'Introduce an applied tooling sequence around deployment, cloud, orchestration, and production workflows.',
    },
    {
      title: 'Expand Applied Data And ML Practice',
      matcher: ['machine learning', 'data warehousing', 'data analysis', 'data visualization', 'statistics', 'predictive modeling', 'feature engineering', 'pandas', 'scikit-learn'],
      summary: 'Add hands-on labs and mini-projects so students move from theory coverage to role-relevant implementation depth.',
    },
  ];

  const assigned = new Set();
  const cards = groups
    .map((group) => {
      const skills = missing.filter((item) => {
        const normalized = item.skill.toLowerCase();
        const matched = group.matcher.some((term) => normalized.includes(term) || term.includes(normalized));
        if (matched) assigned.add(item.skill);
        return matched;
      });

      if (skills.length === 0) return null;

      return {
        title: group.title,
        priority: skills.some((item) => item.coverage_pct === 0) ? 'Priority High' : 'Priority Medium',
        summary: group.summary,
        skills: skills.map((item) => item.skill),
        recommendation: lowestReadinessCourses.length > 0
          ? `Start rollout in ${lowestReadinessCourses.join(' and ')}, then propagate the module pattern across the remaining uploaded courses.`
          : 'Roll this out first in the lowest-readiness courses and then standardize the module across the curriculum.',
      };
    })
    .filter((item) => item && item.skills.length > 0);

  const unassigned = missing.filter((item) => !assigned.has(item.skill));
  if (unassigned.length > 0) {
    cards.push({
      title: 'Close Remaining Role-Specific Gaps',
      priority: 'Priority Medium',
      summary: `These additional skills still affect ${targetRole} readiness and should be covered through electives, labs, or capstone work.`,
      skills: unassigned.map((item) => item.skill),
      recommendation: 'Bundle these into one applied track instead of creating one separate intervention per skill.',
    });
  }

  return cards;
}

export function aggregateUniversityAnalysis(results, files, targetRole) {
  const totalCourses = results.length;
  const demandMap = new Map();
  const coveredUnion = new Set();
  const missingUnion = new Set();

  const courseAnalyses = results.map((result, index) => {
    const gap = result.gap_analysis || {};
    const coveredSkills = gap.covered_skills || [];
    const missingSkills = gap.missing_skills || [];
    const filename = files[index]?.name || `Course ${index + 1}`;

    coveredSkills.forEach((skill) => coveredUnion.add(skill));
    missingSkills.forEach((item) => missingUnion.add(item.skill));

    Object.entries(gap.skill_demand || {}).forEach(([skill, data]) => {
      const key = normalizeSkillKey(skill);
      const existing = demandMap.get(key) || {
        skill,
        totalDemand: 0,
        coveredCourses: 0,
        mentions: 0,
      };

      existing.totalDemand += Number(data?.demand_score || 0);
      existing.mentions += Number(data?.mentions || 0);
      if (coveredSkills.some((coveredSkill) => normalizeSkillKey(coveredSkill) === key)) {
        existing.coveredCourses += 1;
      }
      demandMap.set(key, existing);
    });

    return {
      courseName: filename.replace(/\.(pdf|txt)$/i, ''),
      filename,
      readiness: Math.round(Number(gap.readiness_score || 0)),
      coveredSkills,
      missingSkills,
      topCovered: coveredSkills,
      topMissing: missingSkills,
    };
  });

  const aggregatedSkillDemand = {};
  Array.from(demandMap.values())
    .sort((a, b) => b.totalDemand - a.totalDemand)
    .forEach((item) => {
      aggregatedSkillDemand[item.skill] = {
        demand_score: Number((item.totalDemand / Math.max(totalCourses, 1)).toFixed(2)),
        mentions: item.mentions,
        coverage_pct: Math.round((item.coveredCourses / Math.max(totalCourses, 1)) * 100),
        covered_courses: item.coveredCourses,
        course_count: totalCourses,
      };
    });

  const missingSkills = Object.values(aggregatedSkillDemand)
    .filter((item) => item.coverage_pct < 100)
    .map((item) => ({
      skill: item.skill,
      demand_score: item.demand_score,
      mentions: item.mentions,
      coverage_pct: item.coverage_pct,
      courses_missing: totalCourses - item.covered_courses,
    }))
    .sort((a, b) => b.demand_score - a.demand_score);

  const coveredSkills = Object.values(aggregatedSkillDemand)
    .filter((item) => item.coverage_pct > 0)
    .sort((a, b) => b.coverage_pct - a.coverage_pct || b.demand_score - a.demand_score)
    .map((item) => item.skill);

  const averageReadiness = totalCourses
    ? Math.round(courseAnalyses.reduce((sum, course) => sum + course.readiness, 0) / totalCourses)
    : 0;

  return {
    analysisType: 'university',
    targetRole,
    course_analyses: courseAnalyses,
    university_summary: {
      total_courses: totalCourses,
      average_readiness: averageReadiness,
      covered_skill_count: coveredUnion.size,
      missing_skill_count: missingUnion.size,
    },
    gap_analysis: {
      readiness_score: averageReadiness,
      covered_skills: coveredSkills,
      missing_skills: missingSkills,
      skill_demand: aggregatedSkillDemand,
      covered_skill_details: coveredSkills.map((skill) => ({
        skill,
        demand_score: aggregatedSkillDemand[skill]?.demand_score || 0,
        coverage_pct: aggregatedSkillDemand[skill]?.coverage_pct || 0,
      })),
      trending_skills: Object.values(aggregatedSkillDemand)
        .sort((a, b) => b.demand_score - a.demand_score)
        .slice(0, 5)
        .map((item) => ({
          skill: item.skill,
          demand_score: item.demand_score,
          coverage_pct: item.coverage_pct,
        })),
      insights: missingSkills.slice(0, 3).map(
        (item) => `${item.skill} is missing in ${item.courses_missing} of ${totalCourses} uploaded courses.`
      ),
      ai_suggestions: missingSkills.slice(0, 3).map(
        (item) => `Add ${item.skill} to the courses missing it to improve ${targetRole} readiness.`
      ),
      taught_but_not_needed: [],
    },
  };
}
