from datetime import datetime, timezone
import collections
import re

SKILL_ALIASES = {
    "oop": "object-oriented programming",
    "object oriented programming": "object-oriented programming",
    "cnn": "convolutional neural networks",
    "rnn": "recurrent neural networks",
    "lstm": "long short term memory",
    "gru": "gated recurrent unit",
    "hdfs": "hadoop distributed file system",
    "hive": "apache hive",
    "pig": "apache pig",
    "nosql databases": "nosql",
    "relational databases": "sql",
    "database management": "sql",
}

RELATED_SKILL_GROUPS = [
    {"machine learning", "deep learning", "neural networks", "artificial intelligence"},
    {"data analysis", "data analytics", "big data", "big data processing", "data science"},
    {"sql", "relational databases", "database management"},
    {"nosql", "nosql databases", "mongodb", "redis", "cassandra", "hbase", "hadoop", "apache hive", "hive", "apache pig", "pig"},
    {"statistics", "mathematics", "probability"},
    {"object-oriented programming", "java", "python", "programming"},
    {"tensorflow", "keras", "pytorch", "deep learning"},
]

SEMANTIC_COVERAGE_RULES = {
    "machine learning": {
        "machine learning": 1.0,
        "deep learning": 0.95,
        "neural networks": 0.9,
        "convolutional neural networks": 0.85,
        "recurrent neural networks": 0.85,
        "long short term memory": 0.8,
        "gated recurrent unit": 0.75,
        "artificial intelligence": 0.8,
    },
    "deep learning": {
        "deep learning": 1.0,
        "neural networks": 0.9,
        "convolutional neural networks": 0.9,
        "recurrent neural networks": 0.9,
        "long short term memory": 0.85,
        "gated recurrent unit": 0.8,
        "machine learning": 0.7,
    },
    "tensorflow": {
        "tensorflow": 1.0,
        "deep learning": 0.75,
        "neural networks": 0.7,
        "convolutional neural networks": 0.7,
        "recurrent neural networks": 0.7,
    },
    "pytorch": {
        "pytorch": 1.0,
        "deep learning": 0.75,
        "neural networks": 0.7,
        "convolutional neural networks": 0.7,
        "recurrent neural networks": 0.7,
    },
    "data science": {
        "data science": 1.0,
        "data analysis": 0.85,
        "big data": 0.8,
        "big data processing": 0.8,
        "machine learning": 0.75,
        "deep learning": 0.65,
        "hadoop": 0.7,
        "apache hive": 0.65,
        "apache pig": 0.65,
    },
    "data analysis": {
        "data analysis": 1.0,
        "data analytics": 0.95,
        "data science": 0.8,
        "big data": 0.7,
        "big data processing": 0.7,
    },
    "predictive modeling": {
        "machine learning": 0.8,
        "deep learning": 0.7,
        "data science": 0.7,
        "statistics": 0.6,
    },
    "statistics": {
        "statistics": 1.0,
        "mathematics": 0.75,
        "probability": 0.8,
        "machine learning": 0.55,
        "data science": 0.5,
    },
    "sql": {
        "sql": 1.0,
        "relational databases": 0.95,
        "database management": 0.9,
        "hadoop": 0.45,
        "apache hive": 0.75,
    },
    "nosql": {
        "nosql": 1.0,
        "nosql databases": 1.0,
        "hadoop": 0.75,
        "apache hive": 0.7,
        "apache pig": 0.65,
        "big data": 0.7,
        "big data processing": 0.7,
    },
    "hadoop": {
        "hadoop": 1.0,
        "big data": 0.9,
        "big data processing": 0.9,
        "apache hive": 0.85,
        "apache pig": 0.85,
        "map reduce": 0.85,
        "nosql": 0.75,
        "data engineering": 0.7,
    },
    "scikit-learn": {
        "machine learning": 0.8,
        "data science": 0.7,
        "python": 0.55,
    },
    "python": {
        "python": 1.0,
        "java": 0.45,
        "object-oriented programming": 0.35,
        "programming": 0.6,
    },
    "programming": {
        "python": 0.7,
        "java": 0.7,
        "object-oriented programming": 0.65,
        "machine learning": 0.3,
    },
}

def normalize_skill_name(skill: str) -> str:
    cleaned = re.sub(r"\s+", " ", skill.strip()).lower()
    cleaned = cleaned.replace("–", "-").replace("—", "-")
    return SKILL_ALIASES.get(cleaned, cleaned)

def skills_match(syllabus_skill: str, industry_skill: str) -> bool:
    return skill_match_score(syllabus_skill, industry_skill) >= 0.6

def skill_match_score(syllabus_skill: str, industry_skill: str) -> float:
    normalized_syllabus = normalize_skill_name(syllabus_skill)
    normalized_industry = normalize_skill_name(industry_skill)

    if normalized_syllabus == normalized_industry:
        return 1.0

    if normalized_syllabus in normalized_industry or normalized_industry in normalized_syllabus:
        return 0.9

    syllabus_tokens = set(re.findall(r"[a-z0-9\+#\.]+", normalized_syllabus))
    industry_tokens = set(re.findall(r"[a-z0-9\+#\.]+", normalized_industry))
    if syllabus_tokens and industry_tokens and len(syllabus_tokens & industry_tokens) >= 2:
        return 0.8

    rule_score = SEMANTIC_COVERAGE_RULES.get(normalized_industry, {}).get(normalized_syllabus)
    if rule_score is not None:
        return rule_score

    reverse_rule_score = SEMANTIC_COVERAGE_RULES.get(normalized_syllabus, {}).get(normalized_industry)
    if reverse_rule_score is not None:
        return reverse_rule_score * 0.9

    for group in RELATED_SKILL_GROUPS:
        if normalized_syllabus in group and normalized_industry in group:
            return 0.7

    return 0.0

def calculate_time_weight(job_date_str: str) -> float:
    """
    Returns time-weighted scoring: 
      ≤3 days → 1.0
      ≤7 days → 0.8
      ≤30 days → 0.5
      older → 0.2
    """
    try:
        # job_date_str usually in ISO8601 string like "2026-03-16T12:00:00Z"
        # Removing Z and parsing
        job_date = datetime.fromisoformat(job_date_str.replace("Z", "+00:00"))
        if job_date.tzinfo is None:
            job_date = job_date.replace(tzinfo=timezone.utc)
        now = datetime.now(timezone.utc)
        delta_days = (now - job_date).days
        
        if delta_days <= 3:
            return 1.0
        elif delta_days <= 7:
            return 0.8
        elif delta_days <= 30:
            return 0.5
        else:
            return 0.2
    except Exception as e:
        print(f"Error parsing date {job_date_str}: {e}")
        return 0.5 # Default

def analyze_gap(syllabus_skills: list[str], jobs_data: list, all_extracted_job_skills: dict[str, list[str]]) -> dict:
    """
    Analyzes the curriculum vs industry gap.
    syllabus_skills: Extracted from syllabus.
    jobs_data: The list of dicts with job metadata including `date`.
    all_extracted_job_skills: A mapping from job url to its list of skills extracted.
    """
    # Normalize syllabus skills (lowercase for matching, keep original for display)
    syllabus_map = {normalize_skill_name(s): s for s in syllabus_skills}
    
    # Calculate demand scores for each skill found in jobs
    skill_demand = collections.defaultdict(float)
    skill_mentions = collections.defaultdict(int)
    
    for job in jobs_data:
        weight = calculate_time_weight(job.get("date", ""))
        job_skills = all_extracted_job_skills.get(job.get("url"), [])
        
        # Avoid counting same skill twice in one job
        unique_skills_in_job = set([normalize_skill_name(s) for s in job_skills])
        for skill_lower in unique_skills_in_job:
            skill_demand[skill_lower] += weight
            skill_mentions[skill_lower] += 1
            
    # Normalize back to display strings (using the most common casing or capitalise)
    display_skills = {}
    for job_url, skills in all_extracted_job_skills.items():
        for skill in skills:
            display_skills[normalize_skill_name(skill)] = skill

    industry_skills_weighted = []
    skill_demand_map = {}
    
    for skill_lower, score in skill_demand.items():
        # Classify Demand Level
        if score >= 5.0:
            demand_level = "High"
        elif score >= 2.0:
            demand_level = "Medium"
        else:
            demand_level = "Low"
            
        skill_item = {
            "skill": display_skills.get(skill_lower, skill_lower.title()),
            "demand_score": round(score, 2),
            "mentions": skill_mentions[skill_lower],
            "demand": demand_level
        }
        industry_skills_weighted.append(skill_item)
        skill_demand_map[skill_item["skill"]] = {
            "demand_score": skill_item["demand_score"],
            "mentions": skill_item["mentions"],
            "demand": skill_item["demand"],
        }
        
    # Sort by score desc
    industry_skills_weighted.sort(key=lambda x: x["demand_score"], reverse=True)
    
    # Gap Analysis
    covered_skills = []
    covered_skill_details = []
    missing_skills = []
    
    total_important_skills = 0
    covered_important_skills = 0
    
    for item in industry_skills_weighted:
        best_match = None
        best_match_score = 0.0
        for _, display_value in syllabus_map.items():
            match_score = skill_match_score(display_value, item["skill"])
            if match_score > best_match_score:
                best_match_score = match_score
                best_match = display_value

        if best_match_score >= 0.6 and best_match:
            covered_skills.append(item["skill"])
            covered_skill_details.append({
                **item,
                "matched_with": best_match,
                "coverage_score": round(best_match_score, 2),
            })
            total_important_skills += item["demand_score"]
            covered_important_skills += item["demand_score"] * best_match_score
        else:
            missing_skills.append(item)
            total_important_skills += item["demand_score"]

    taught_but_not_needed = []
    for s_lower, display_val in syllabus_map.items():
        if not any(skills_match(display_val, display_skills.get(industry_skill, industry_skill.title())) for industry_skill in skill_demand):
            taught_but_not_needed.append(display_val)
            
    # Calculate Readiness Score (0-100) across all weighted industry demand.
    readiness_score = 0
    if total_important_skills > 0:
        readiness_score = int(round((covered_important_skills / total_important_skills) * 100))

    # Generate Insights
    top_missing = missing_skills[:3]
    insights = []
    for missing in top_missing:
        pct = int((missing["mentions"] / max(1, len(jobs_data))) * 100)
        insights.append(f"{missing['skill']} appears in {pct}% of recent jobs but is not taught.")
        
    ai_suggestions = []
    for missing in top_missing:
        ai_suggestions.append(f"Add '{missing['skill']}' to the relevant upcoming course to bridge the industry gap.")
        
    return {
        "readiness_score": readiness_score,
        "covered_skills": covered_skills,
        "covered_skill_details": covered_skill_details,
        "missing_skills": missing_skills,
        "skill_demand": skill_demand_map,
        "taught_but_not_needed": taught_but_not_needed,
        "insights": insights,
        "ai_suggestions": ai_suggestions,
        "trending_skills": industry_skills_weighted[:5]
    }
