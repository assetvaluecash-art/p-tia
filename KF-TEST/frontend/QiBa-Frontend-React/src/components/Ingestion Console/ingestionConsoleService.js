
const BASE_URL = import.meta.env.VITE_PULSE
export async function ingestionApi(formData) {
    const url = `${BASE_URL}/knowledge/jobs/upload`;
    try {
        const response = await fetch(url, {
            method: "POST",
            body: formData,
        });

        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }

        return await response.json();
    } catch (error) {
        console.error("POST API error:", error);
        throw error;
    }
}

export async function getIngestionDomains() {
    const url = `${BASE_URL}/knowledge/domains`;

    try {
        const response = await fetch(url, {
            method: "GET",
            headers: {
                Accept: "application/json",
            },
        });

        if (!response.ok) {
            throw new Error(`Failed to fetch domains: ${response.status}`);
        }

        const data = await response.json();
        return data;
    } catch (error) {
        console.error("Error fetching ingestion domains:", error);
        throw error;

    }
}


export async function getJobs() {
    const url = `${BASE_URL}/knowledge/jobs`;

    try {
        const response = await fetch(url, {
            method: "GET",
            headers: {
                Accept: "application/json",
            },
        });

        if (!response.ok) {
            throw new Error(`Failed to fetch domains: ${response.status}`);
        }

        const data = await response.json();
        return data;
    } catch (error) {
        console.error("Error fetching ingestion domains:", error);
        throw error;

    }
}

export const downloadIngestionReport = async (jobId) => {
    try {
        const response = await fetch(
            `${BASE_URL}/knowledge/reports/get-report/${jobId}`,
            {
                method: "GET",
                headers: {
                    accept: "application/json",
                },
            }
        );

        if (!response.ok) {
            throw new Error(`Error ${response.status}: ${response.statusText}`);
        }

        const blob = await response.blob();


        const contentDisposition = response.headers.get("Content-Disposition");
        console.log({ contentDisposition })
        let fileName = jobId;

        if (contentDisposition && contentDisposition.includes("filename=")) {
            fileName = contentDisposition
                .split("filename=")[1]
                .replace(/"/g, "");
        }


        const url = window.URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.URL.revokeObjectURL(url);
    } catch (error) {
        console.error("Failed to download report:", error);
        throw error;
    }
};



export const normalizeJobs = (apiResponse) => {
    return apiResponse.jobs.map((job) => ({
        jobId: job.job_id,
        status: job.status,
        domain: job.domain,
        phase: job.phase,
        progress: job.progress_pct,
        startTime: job.start_time,
        endTime: job.end_time,
    }));
};

