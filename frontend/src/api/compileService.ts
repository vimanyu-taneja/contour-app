/**
 * compileService.ts
 * 
 * API client for communicating with the LaTeX compilation backend.
 * Handles HTTP requests, error parsing, and response processing.
 */

/** Base URL for the compilation API */
const API_BASE_URL = 'http://localhost:3001';

/** Compilation endpoint path */
const COMPILE_ENDPOINT = '/compile';

/**
 * Result of a successful compilation
 */
export interface CompileSuccess {
  success: true;
  pdfBlob: Blob;
}

/**
 * Result of a failed compilation
 */
export interface CompileError {
  success: false;
  error: string;
}

export type CompileResult = CompileSuccess | CompileError;

/**
 * Additional file to include in compilation (e.g., .bib files)
 */
export interface AdditionalFile {
  name: string;
  content: string;
}

/**
 * Compiles LaTeX source code into a PDF document.
 * 
 * @param latexContent - The LaTeX source code to compile
 * @param additionalFiles - Optional array of additional files (e.g., .bib files)
 * @param signal - Optional AbortSignal for cancelling the request
 * @returns Promise resolving to either a PDF blob or an error message
 */
export async function compileLatex(
  latexContent: string,
  additionalFiles?: AdditionalFile[],
  signal?: AbortSignal
): Promise<CompileResult> {
  try {
    const response = await fetch(`${API_BASE_URL}${COMPILE_ENDPOINT}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ 
        latex: latexContent,
        files: additionalFiles || []
      }),
      signal,
    });

    if (!response.ok) {
      // Attempt to extract detailed error message from response
      const errorMessage = await parseErrorResponse(response);
      return { success: false, error: errorMessage };
    }

    // Success: return the PDF as a blob
    const pdfBlob = await response.blob();
    return { success: true, pdfBlob };
  } catch (error) {
    // Re-throw abort errors to be handled by caller
    if (error instanceof Error && error.name === 'AbortError') {
      throw error;
    }

    // Network or other errors
    const errorMessage = error instanceof Error 
      ? error.message 
      : 'Network error occurred';
    return { success: false, error: errorMessage };
  }
}

/**
 * Parses an error response from the compile API.
 * Attempts to extract structured error info, falls back to HTTP status.
 */
async function parseErrorResponse(response: Response): Promise<string> {
  try {
    const errorData = await response.json();
    let message = errorData.error || 'Compilation failed';
    
    // Append logs if available for debugging
    if (errorData.logs) {
      message += `\n\n${errorData.logs}`;
    }
    return message;
  } catch {
    // JSON parsing failed, use HTTP status
    return `HTTP ${response.status}: ${response.statusText}`;
  }
}

