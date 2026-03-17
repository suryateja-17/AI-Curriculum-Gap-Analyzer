import React, { createContext, useContext, useState, useEffect } from 'react';

const AnalysisContext = createContext(null);

const normalizeSkillItem = (skill) => {
  if (typeof skill === 'string') {
    return {
      skill,
      demand_score: 0,
      mentions: 0,
      demand: 'Low',
      coverage_pct: 0,
      courses_missing: 0,
      matched_with: '',
      coverage_score: 0,
    };
  }

  return {
    skill: skill?.skill || '',
    demand_score: Number(skill?.demand_score ?? skill?.score ?? 0),
    mentions: Number(skill?.mentions ?? 0),
    demand: skill?.demand || 'Low',
    coverage_pct: Number(skill?.coverage_pct ?? 0),
    courses_missing: Number(skill?.courses_missing ?? 0),
    matched_with: skill?.matched_with || '',
    coverage_score: Number(skill?.coverage_score ?? 0),
  };
};

const normalizeAnalysisData = (rawData) => {
  if (!rawData) return null;

  const rawGap = rawData.gap_analysis || rawData;
  const coveredSkillDetails = (rawGap.covered_skill_details || rawGap.covered_skills || []).map(normalizeSkillItem);
  const coveredSkills = coveredSkillDetails.map((item) => item.skill).filter(Boolean);
  const missingSkills = (rawGap.missing_skills || []).map(normalizeSkillItem);
  const trendingSkills = (rawGap.trending_skills || []).map(normalizeSkillItem);
  const rawSkillDemand = rawGap.skill_demand || {};

  const skillDemand = Object.keys(rawSkillDemand).reduce((acc, key) => {
    const value = rawSkillDemand[key] || {};
    acc[key] = {
      demand_score: Number(value.demand_score ?? value.score ?? 0),
      mentions: Number(value.mentions ?? 0),
      demand: value.demand || 'Low',
      coverage_pct: Number(value.coverage_pct ?? 0),
      covered_courses: Number(value.covered_courses ?? 0),
      course_count: Number(value.course_count ?? 0),
    };
    return acc;
  }, {});

  const gapAnalysis = {
    readiness_score: Number(rawGap.readiness_score ?? 0),
    covered_skills: coveredSkills,
    covered_skill_details: coveredSkillDetails,
    missing_skills: missingSkills,
    trending_skills: trendingSkills,
    skill_demand: skillDemand,
    insights: rawGap.insights || [],
    ai_suggestions: rawGap.ai_suggestions || [],
    taught_but_not_needed: rawGap.taught_but_not_needed || [],
  };

  return {
    ...rawData,
    analysisType: rawData.analysisType || '',
    course_analyses: rawData.course_analyses || [],
    university_summary: rawData.university_summary || null,
    targetRole: rawData.targetRole || rawData.target_role || 'Software Engineer',
    gap_analysis: gapAnalysis,
    readiness_score: gapAnalysis.readiness_score,
    covered_skills: gapAnalysis.covered_skills,
    missing_skills: gapAnalysis.missing_skills,
    trending_skills: gapAnalysis.trending_skills,
    insights: gapAnalysis.insights,
    ai_suggestions: gapAnalysis.ai_suggestions,
    taught_but_not_needed: gapAnalysis.taught_but_not_needed,
  };
};

export const useAnalysis = () => {
  const context = useContext(AnalysisContext);
  if (!context) {
    throw new Error('useAnalysis must be used within an AnalysisProvider');
  }
  return context;
};

export const AnalysisProvider = ({ children }) => {
  // Try to load initial state from local storage
  const loadInitialState = () => {
    try {
      const savedState = localStorage.getItem('curriculumAnalysisState');
      if (savedState) {
        return normalizeAnalysisData(JSON.parse(savedState));
      }
    } catch (e) {
      console.error("Failed to load state from local storage:", e);
    }
    return null;
  };

  const [analysisData, setAnalysisDataState] = useState(loadInitialState);

  const setAnalysisData = (nextValue) => {
    if (typeof nextValue === 'function') {
      setAnalysisDataState((previousValue) => normalizeAnalysisData(nextValue(previousValue)));
      return;
    }

    setAnalysisDataState(normalizeAnalysisData(nextValue));
  };

  // Sync state to local storage whenever it changes
  useEffect(() => {
    if (analysisData) {
      try {
        localStorage.setItem('curriculumAnalysisState', JSON.stringify(analysisData));
      } catch (e) {
        console.error("Failed to save state to local storage:", e);
      }
    } else {
      localStorage.removeItem('curriculumAnalysisState');
    }
  }, [analysisData]);

  const clearAnalysis = () => {
    setAnalysisData(null);
  };

  return (
    <AnalysisContext.Provider value={{ analysisData, setAnalysisData, clearAnalysis }}>
      {children}
    </AnalysisContext.Provider>
  );
};
