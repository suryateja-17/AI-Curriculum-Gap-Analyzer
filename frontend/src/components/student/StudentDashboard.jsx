import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Upload, Search, Target, AlertCircle, CheckCircle, TrendingUp, Info } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../ui/Card';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { Progress } from '../ui/Progress';
import axios from 'axios';
import { useAnalysis } from '../../context/AnalysisContext';
import AnalysisLoader from '../ui/AnalysisLoader';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000';

const formatApiError = (err) => {
  if (err.response) {
    return err.response.data?.detail || `Server error: ${err.response.status} ${err.response.statusText}`;
  }
  if (err.code === 'ERR_NETWORK' || err.message.includes('Network Error')) {
    return `Network error: cannot connect to backend at ${API_BASE_URL}. Please start backend server and verify port.`;
  }
  return err.message || 'Error occurred during analysis.';
};

export default function StudentDashboard() {
  const { analysisData, setAnalysisData } = useAnalysis();
  const [file, setFile] = useState(null);
  const [targetRole, setTargetRole] = useState(analysisData?.targetRole || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Extract metrics safely
  const readiness = analysisData ? Math.round(analysisData.gap_analysis?.readiness_score || 0) : 0;
  const missingSkills = analysisData?.gap_analysis?.missing_skills || [];
  const missingCount = missingSkills.length;
  const coveredSkills = analysisData?.gap_analysis?.covered_skills || [];
  const coveredCount = coveredSkills.length;

  const allTrendingKeys = analysisData ? Object.keys(analysisData.gap_analysis?.skill_demand || {}) : [];
  const trendingSkills = allTrendingKeys
    .sort((a, b) => analysisData.gap_analysis.skill_demand[b].demand_score - analysisData.gap_analysis.skill_demand[a].demand_score)
    .slice(0, 5);

  const top3Trending = trendingSkills.slice(0, 3);
  
  // Recharts data format
  const barChartData = trendingSkills.map(skill => ({
    name: skill,
    Demand: (analysisData.gap_analysis.skill_demand[skill].demand_score * 10).toFixed(1)
  }));

  const pieData = [
    { name: 'Covered', value: readiness, color: '#22C55E' },
    { name: 'Missing', value: 100 - readiness, color: '#1F2937' }
  ];

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      setFile(e.target.files[0]);
    }
  };

  const handleAnalyze = async () => {
    if (!file && !analysisData) {
      setError('Please upload your syllabus PDF or TXT to begin.');
      return;
    }
    
    setLoading(true);
    setError('');

    try {
      const selectedRole = targetRole.trim() || 'Software Engineer';

      if (file) {
        const formData = new FormData();
        formData.append('file', file);
        await axios.post(`${API_BASE_URL}/upload`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
      }

      const analysisForm = new FormData();
      analysisForm.append('query', selectedRole);
      const result = await axios.post(`${API_BASE_URL}/analyze`, analysisForm);
      
      setAnalysisData({
        ...result.data,
        targetRole: selectedRole,
        timestamp: new Date().toISOString()
      });
      
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-500 pb-12">
      {/* SECTION 1: INPUT CARD */}
      <Card>
        <CardContent className="p-8">
          <div className="flex flex-col md:flex-row gap-6">
            <div className="flex-1">
              <label className="block text-sm font-semibold text-gray-300 mb-2">Upload Syllabus (PDF/TXT)</label>
              <div 
                className={`border-2 border-dashed rounded-xl h-16 flex flex-col items-center justify-center cursor-pointer transition-colors
                  ${file ? 'border-indigo-500/50 bg-indigo-500/5' : 'border-gray-700 bg-gray-900/50 hover:border-gray-500'}`}
              >
                <label className="text-sm font-medium cursor-pointer w-full text-center flex items-center justify-center gap-2 h-full">
                  {file ? (
                    <><CheckCircle className="w-5 h-5 text-indigo-400"/> <span className="text-indigo-400">{file.name}</span></>
                  ) : (
                    <><Upload className="w-5 h-5 text-gray-400"/> <span className="text-gray-400">Drag & drop or browse</span></>
                  )}
                  <input type="file" className="hidden" onChange={handleFileChange} accept=".pdf,.txt" disabled={loading} />
                </label>
              </div>
            </div>
            
            <div className="flex-1">
              <label className="block text-sm font-semibold text-gray-300 mb-2">Target Role</label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500" />
                <input
                  type="text"
                  disabled={loading}
                  value={targetRole}
                  onChange={(e) => setTargetRole(e.target.value)}
                  className="w-full bg-gray-900 border border-gray-700 rounded-xl py-3 pl-10 pr-4 text-white focus:ring-1 focus:ring-indigo-500 outline-none h-16 transition-all"
                  placeholder="Software Engineer"
                />
              </div>
            </div>
            
            <div className="flex items-end">
              <Button size="lg" onClick={handleAnalyze} disabled={loading || (!file && !analysisData)} className="h-16 px-8 text-md font-bold w-full md:w-auto">
                Analyze
              </Button>
            </div>
          </div>
          {error && (
            <div className="mt-4 text-red-400 text-sm bg-red-500/10 p-4 rounded-lg border border-red-500/20 flex items-center gap-2">
              <AlertCircle className="w-5 h-5 shrink-0" />
              <p>{error}</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* SECTION 2: LOADING STATE */}
      <AnimatePresence mode="wait">
        {loading && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
             <Card className="p-12 border-indigo-500/30 bg-indigo-500/5">
                <div className="flex flex-col items-center text-center">
                  <div className="w-12 h-12 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin mb-4" />
                  <p className="text-indigo-400 font-medium text-lg">Analyzing curriculum vs real-time job trends...</p>
                </div>
             </Card>
          </motion.div>
        )}
      </AnimatePresence>

      {/* SECTION 3: RESULTS */}
      <AnimatePresence>
        {!loading && analysisData && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-8">
            
            {/* SECTION 4: METRICS CARDS */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              <Card>
                <CardContent className="p-6">
                  <p className="text-sm font-medium text-gray-400 mb-1">Readiness Score</p>
                  <div className="flex items-end justify-between mb-4">
                    <span className="text-4xl font-bold tracking-tight text-white">{readiness}%</span>
                    <Target className="w-6 h-6 text-indigo-400" />
                  </div>
                  <Progress value={readiness} className="h-2" indicatorColor="bg-indigo-500" />
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-6">
                  <p className="text-sm font-medium text-gray-400 mb-1">Missing Skills</p>
                  <div className="flex items-end justify-between">
                    <span className="text-4xl font-bold tracking-tight text-red-500">{missingCount}</span>
                    <AlertCircle className="w-6 h-6 text-red-500/50" />
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-6">
                  <p className="text-sm font-medium text-gray-400 mb-1">Covered Skills</p>
                  <div className="flex items-end justify-between">
                    <span className="text-4xl font-bold tracking-tight text-green-500">{coveredCount}</span>
                    <CheckCircle className="w-6 h-6 text-green-500/50" />
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-6">
                  <p className="text-sm font-medium text-gray-400 mb-2">Trending Need</p>
                  <div className="space-y-1">
                    {top3Trending.map((t, idx) => (
                      <div key={idx} className="flex justify-between items-center text-sm">
                        <span className="text-gray-300 truncate max-w-[120px]">{t}</span>
                        <Badge variant="outline" className="text-[10px] py-0 border-indigo-500/30 text-indigo-300">#{idx+1}</Badge>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* SECTION 7: CHARTS (Bar + Pie) */}
              <div className="lg:col-span-2 space-y-6">
                
                {/* Visual Ranked Trending Cards (SECTION 6) */}
                <Card className="bg-gradient-to-br from-indigo-500/10 to-transparent border-indigo-500/20">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                       <TrendingUp className="w-5 h-5 text-indigo-400" />
                       High Demand Trending Skills
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="grid grid-cols-3 gap-4">
                    {top3Trending.map((skill, i) => (
                      <div key={i} className="bg-gray-900 border border-gray-800 p-4 rounded-xl flex items-center justify-between">
                        <div>
                          <p className="text-lg font-bold text-white mb-1">#{i + 1}</p>
                          <p className="text-sm font-medium text-gray-300">{skill}</p>
                        </div>
                        <div className="flex bg-indigo-500/20 px-2 py-1 rounded text-xs font-bold text-indigo-400">
                          {i === 0 ? 'High' : i === 1 ? 'High' : 'Med'}
                        </div>
                      </div>
                    ))}
                  </CardContent>
                </Card>

                <div className="grid grid-cols-2 gap-6">
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-sm text-gray-400">Skill Demand Index</CardTitle>
                    </CardHeader>
                    <CardContent className="h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={barChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                          <XAxis dataKey="name" tick={{fill: '#9CA3AF', fontSize: 12}} axisLine={false} tickLine={false} />
                          <YAxis tick={{fill: '#9CA3AF', fontSize: 12}} axisLine={false} tickLine={false} />
                          <Tooltip cursor={{fill: '#1F2937'}} contentStyle={{backgroundColor: '#111827', borderColor: '#374151', color: '#fff'}} />
                          <Bar dataKey="Demand" fill="#6366F1" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle className="text-sm text-gray-400">Total Preparedness</CardTitle>
                    </CardHeader>
                    <CardContent className="h-64 relative flex items-center justify-center">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie data={pieData} innerRadius={60} outerRadius={80} paddingAngle={2} dataKey="value" stroke="none">
                            {pieData.map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={entry.color} />
                            ))}
                          </Pie>
                        </PieChart>
                      </ResponsiveContainer>
                      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center">
                        <span className="text-3xl font-bold text-white">{readiness}%</span>
                        <span className="text-xs font-semibold text-green-500">READY</span>
                      </div>
                    </CardContent>
                  </Card>
                </div>
              </div>

              {/* Side Panels */}
              <div className="space-y-6">
                {/* SECTION 5: SKILL TAGS */}
                <Card>
                 <CardHeader>
                    <CardTitle className="text-sm text-gray-400">Curriculum Skill Coverage</CardTitle>
                 </CardHeader>
                 <CardContent className="flex flex-wrap gap-2">
                   {coveredSkills.map(s => <Badge key={s} variant="success">{s}</Badge>)}
                   {missingSkills.map(m => <Badge key={m.skill} variant="error">{m.skill}</Badge>)}
                 </CardContent>
                </Card>

                {/* SECTION 8: GAP EXPLANATION CARDS */}
                <Card className="border-red-900/30">
                  <CardHeader>
                    <CardTitle className="text-sm text-red-400 flex items-center gap-2">
                      <AlertCircle className="w-4 h-4" /> Crucial Gaps Active
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {missingSkills.slice(0, 4).map((m, i) => (
                      <div key={i} className="bg-gray-900/50 p-3 rounded-lg border border-red-900/20">
                        <p className="font-semibold text-gray-200 text-sm mb-1">{m.skill}</p>
                        <p className="text-xs text-gray-400 flex items-center gap-1">
                          <Info className="w-3 h-3 text-red-500" />
                          Appears in {Math.round(m.demand_score * 20)}% of recent jobs but missing.
                        </p>
                      </div>
                    ))}
                    {missingSkills.length === 0 && <p className="text-sm text-gray-500">No critical gaps found!</p>}
                  </CardContent>
                </Card>
              </div>

            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
