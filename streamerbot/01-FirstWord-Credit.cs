// First Word — credit +100 points through Charon Bank (replaces Set User Points).
using System;
using System.Net.Http;
using System.Text;
using Newtonsoft.Json;

public class CPHInline
{
    private const int PointAmount = 100;

    public bool Execute()
    {
        string userName = args["userName"].ToString();

        string apiKey = CPH.GetGlobalVar<string>("CharonApiKey") ?? "";
        string bankBase = (CPH.GetGlobalVar<string>("CharonBankUrl") ?? "").Trim().TrimEnd('/');
        if (string.IsNullOrEmpty(apiKey) || string.IsNullOrEmpty(bankBase))
        {
            CPH.LogInfo("[Charon|FirstWord] ERROR: Global variable 'CharonApiKey' or 'CharonBankUrl' is empty.");
            return false;
        }

        var payload = new { username = userName, amount = PointAmount, reason = "firstword" };
        string json = JsonConvert.SerializeObject(payload);

        try
        {
            using (var client = new HttpClient())
            {
                client.DefaultRequestHeaders.Add("X-API-Key", apiKey);
                var content = new StringContent(json, Encoding.UTF8, "application/json");
                HttpResponseMessage resp = client.PostAsync(bankBase + "/api/credit", content)
                                              .GetAwaiter().GetResult();
                string body = resp.Content.ReadAsStringAsync().GetAwaiter().GetResult();
                CPH.SetArgument("HttpStatus", (int)resp.StatusCode);
                CPH.SetArgument("HttpBody", body);
                return (int)resp.StatusCode == 200;
            }
        }
        catch (Exception ex)
        {
            CPH.LogInfo($"[Charon|FirstWord] ERROR: {ex.Message}");
            return false;
        }
    }
}
