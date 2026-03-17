import React, { useState } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '../ui/Card';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { Upload, GraduationCap, AlertCircle, LibraryBig, TrendingUp, CheckCircle2 } from 'lucide-react';
import { useAnalysis } from '../../context/AnalysisContext';
import AnalysisLoader from '../ui/AnalysisLoader';
import axios from 'axios';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { aggregateUniversityAnalysis } from '../../utils/universityAnalysis';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000';

export default function UniversityDashboard() {
  const uploadInputId = 'university-batch-upload';
  const [fileCount, setFileCount] = useState(0);
  const [files, setFiles] = useState(null);
  const { analysisData, setAnalysisData } = useAnalysis();
  const [loading, setLoading] = useState(false);
  const isUniversityAnalysis = analysisData?.analysisType === 'university';
  const [targetRole, setTargetRole] = useState((analysisData?.analysisType === 'university' ? analysisData?.targetRole : '') || '');

  const handleFileChange = (e) => {
    if (e.target.files) {
      setFileCount(e.target.files.length);
      setFiles(e.target.files);
    }
  };

  const handleBatchAnalysis = async () => {
    if (!files || files.length === 0) return;

    setLoading(true);
    try {
      const selectedRole = targetRole.trim() || 'Software Engineer';
      const fileList = Array.from(files);
      const results = [];

      for (const file of fileList) {
        const formData = new FormData();
        formData.append('file', file);

        const uploadRes = await axios.post(`${API_BASE_URL}/upload`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });

        if (uploadRes.status !== 200) {
          throw new Error(`Upload failed: ${uploadRes.status}`);
        }

        const analyzeForm = new FormData();
        analyzeForm.append('query', selectedRole);
        const analyzeRes = await axios.post(`${API_BASE_URL}/analyze`, analyzeForm, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });

        results.push(analyzeRes.data);
      }

      setAnalysisData(aggregateUniversityAnalysis(results, fileList, selectedRole));
    } catch (error) {
      console.error('Batch Analysis Error:', error);
      setAnalysisData(null);
      alert(`Failed to analyze syllabus batch. Check backend URL and that the server is running (${API_BASE_URL}).`);
    } finally {
      setLoading(false);
    }
  };

  const gapAnalysis = isUniversityAnalysis ? analysisData?.gap_analysis : null;
  const summary = isUniversityAnalysis ? analysisData?.university_summary : null;
  const courseRows = isUniversityAnalysis ? (analysisData?.course_analyses || []) : [];
  const missingSkills = gapAnalysis?.missing_skills || [];
  const skillDemand = gapAnalysis?.skill_demand || {};
  const trendingSkill = missingSkills[0]?.skill || 'Not available';

  const chartData = Object.entries(skillDemand)
    .slice(0, 6)
    .map(([skill, metrics]) => ({
      name: skill,
      Coverage: metrics.coverage_pct || 0,
    }));

  return (
    <div className="space-y-8 animate-in fade-in duration-500 pb-12">
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-green-400 to-emerald-400">
            Course-Level Overview
          </h1>
          <p className="text-gray-400 mt-2">Upload multiple syllabi to identify curriculum gaps across courses.</p>
        </div>
      </div>

      <Card>
        <CardContent className="p-8">
          <div className="grid grid-cols-1 lg:grid-cols-[1.4fr_1fr_auto] gap-6 items-end">
            <div className="w-full relative">
              <label
                htmlFor={uploadInputId}
                className={`border-2 border-dashed rounded-xl p-8 text-center transition-colors ${
                  loading ? 'border-gray-700 bg-gray-900/50' : 'border-green-500/30 bg-green-500/5 hover:border-green-500/50'
                } block cursor-pointer`}
              >
                <Upload className={`w-10 h-10 mx-auto mb-3 ${loading ? 'text-gray-500' : 'text-green-400'}`} />
                <span className={`text-sm font-medium ${loading ? 'text-gray-500 pointer-events-none' : 'text-green-300 hover:text-green-200'}`}>
                  {fileCount > 0 ? `${fileCount} Course Syllabi Selected` : 'Drop course syllabus PDFs here'}
                </span>
              </label>
              <input
                id={uploadInputId}
                type="file"
                multiple
                className="hidden"
                onChange={handleFileChange}
                disabled={loading}
                accept=".pdf,.txt"
              />
            </div>

            <div className="w-full">
              <label className="block text-sm font-semibold text-gray-300 mb-2">Target Role</label>
              <input
                type="text"
                disabled={loading}
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                className="w-full bg-gray-900 border border-gray-700 rounded-xl py-4 px-4 text-white focus:ring-1 focus:ring-green-500 outline-none transition-all"
                placeholder="Software Engineer"
              />
            </div>

            <div className="w-full lg:w-auto">
              <Button
                onClick={handleBatchAnalysis}
                disabled={fileCount === 0 || loading}
                className="bg-green-600 hover:bg-green-500 text-white w-full md:w-48 h-14 text-md font-semibold disabled:opacity-50"
              >
                {loading ? 'Processing...' : 'Analyze Batch'}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {loading && (
        <AnalysisLoader message="Aligning batch curriculum data with industry skills matrix..." />
      )}

      {!loading && isUniversityAnalysis && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 animate-in fade-in duration-700">
            <Card>
              <CardContent className="p-6">
                <div className="flex justify-between items-start">
                  <div>
                    <p className="text-gray-400 text-sm font-medium mb-1">Avg Readiness</p>
                    <h3 className="text-3xl font-bold text-white">{summary?.average_readiness || 0}%</h3>
                  </div>
                  <div className="p-2 bg-indigo-500/10 rounded-lg"><GraduationCap className="text-indigo-400 w-5 h-5" /></div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex justify-between items-start">
                  <div>
                    <p className="text-gray-400 text-sm font-medium mb-1">Skills Mapped</p>
                    <h3 className="text-3xl font-bold text-white">{summary?.covered_skill_count || 0}</h3>
                  </div>
                  <div className="p-2 bg-green-500/10 rounded-lg"><LibraryBig className="text-green-400 w-5 h-5" /></div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex justify-between items-start">
                  <div>
                    <p className="text-gray-400 text-sm font-medium mb-1">Total Missing</p>
                    <h3 className="text-3xl font-bold text-red-400">{summary?.missing_skill_count || 0}</h3>
                  </div>
                  <div className="p-2 bg-red-500/10 rounded-lg"><AlertCircle className="text-red-400 w-5 h-5" /></div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex justify-between items-start">
                  <div>
                    <p className="text-gray-400 text-sm font-medium mb-1">Top Trending Gap</p>
                    <h3 className="text-2xl font-bold text-purple-400 overflow-hidden text-ellipsis whitespace-nowrap max-w-[160px]">{trendingSkill}</h3>
                  </div>
                  <div className="p-2 bg-purple-500/10 rounded-lg"><TrendingUp className="text-purple-400 w-5 h-5" /></div>
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm text-gray-400">Industry Skill Coverage across Courses</CardTitle>
                </CardHeader>
                <CardContent className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <XAxis dataKey="name" tick={{ fill: '#9CA3AF', fontSize: 12 }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fill: '#9CA3AF', fontSize: 12 }} axisLine={false} tickLine={false} />
                      <Tooltip cursor={{ fill: '#1F2937' }} contentStyle={{ backgroundColor: '#111827', borderColor: '#374151', color: '#fff' }} />
                      <Bar dataKey="Coverage" fill="#10B981" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-sm text-gray-400">Course Matrix</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left text-gray-300">
                      <thead className="text-xs text-gray-500 uppercase bg-gray-900/50 border-b border-gray-800">
                        <tr>
                          <th className="px-4 py-3 font-medium">Course</th>
                          <th className="px-4 py-3 font-medium">Target Role</th>
                          <th className="px-4 py-3 font-medium">Mapped Skills</th>
                          <th className="px-4 py-3 font-medium text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-800">
                        {courseRows.map((course) => (
                          <tr key={course.filename} className="hover:bg-gray-800/30 transition-colors">
                            <td className="px-4 py-4 font-semibold text-white">{course.courseName}</td>
                            <td className="px-4 py-4">{analysisData.targetRole}</td>
                            <td className="px-4 py-4">
                              <div className="flex flex-wrap gap-2">
                                {course.topCovered.length > 0 ? (
                                  course.topCovered.slice(0, 3).map((skill) => (
                                    <Badge key={skill} variant="outline" className="border-green-500/30 text-green-400">{skill}</Badge>
                                  ))
                                ) : (
                                  <span className="text-gray-500">No mapped skills</span>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-4 text-right">
                              {course.readiness >= 50 ? (
                                <CheckCircle2 className="w-4 h-4 text-green-500 inline" />
                              ) : (
                                <AlertCircle className="w-4 h-4 text-red-500 inline" />
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
          </div>
        </div>
      )}
    </div>
  );
}
